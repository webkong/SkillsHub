# 部署指南

本文说明 SkillsHub 的本地部署和生产部署方式。

## 必需服务

SkillsHub 需要：

- PostgreSQL 16 + pgvector。
- Redis。
- Next.js 运行环境。
- 用于保存 zip 包的 GitHub 仓库或 S3 兼容对象存储。

## 环境变量

复制示例：

```bash
cp .env.example .env
```

### 数据库

```env
DATABASE_URL=postgresql://skillshub:skillshub123@localhost:5432/skillshub
DB_USER=skillshub
DB_PASSWORD=skillshub123
```

如果应用运行在 Docker Compose 内部，数据库 host 使用 `postgres`。如果应用运行在宿主机，使用 `localhost`。

### Redis

```env
REDIS_URL=redis://localhost:6379
```

### 认证

```env
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=replace-with-a-long-random-secret
```

生成本地 secret：

```bash
openssl rand -base64 32
```

### GitHub OAuth

```env
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
```

只有需要 GitHub 登录时才必须配置。

### Skill zip 存储

zip 包可以保存到 GitHub 仓库，也可以保存到 MinIO / 华为云 OBS 等 S3 兼容对象存储。

```env
SKILL_PACKAGE_STORAGE_PROVIDER=github
GITHUB_SKILL_UPLOAD_REPO=owner/skill-packages
GITHUB_SKILL_UPLOAD_BRANCH=main
GITHUB_SKILL_UPLOAD_BASE_PATH=skills
GITHUB_SKILL_UPLOAD_TOKEN=
```

GitHub token 需要目标仓库的 `contents:write` 权限。私有仓库也支持；安装 API 会返回 SkillsHub 服务自己的下载地址，不会把 token 暴露给用户。

S3 兼容存储配置：

```env
SKILL_PACKAGE_STORAGE_PROVIDER=s3
S3_ENDPOINT=https://obs.example.com
S3_REGION=us-east-1
S3_BUCKET=skill-packages
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_BASE_PATH=skills
S3_PUBLIC_BASE_URL=
S3_FORCE_PATH_STYLE=true
S3_PRESIGN_EXPIRES_SECONDS=900
```

如果 bucket 是公开读或前面挂了 CDN，配置 `S3_PUBLIC_BASE_URL`。未配置时，安装 API 会返回预签名下载地址。

### CLI 展示

只有当部署方声明了 CLI 包时，Skill 详情页才显示 CLI 安装命令：

```env
NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND=npm install -g sklhub --registry https://registry.example.com
NEXT_PUBLIC_SKILLSHUB_CLI_BINARY=sklhub
NEXT_PUBLIC_APP_URL=https://skills.example.com
```

`NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND` 为空时，详情页显示 `/api/skills/install/...` 的 curl 命令。

### OpenAI

```env
OPENAI_API_KEY=
```

用于语义搜索和推荐。未配置时会降级到关键词搜索。

## Docker Compose 完整部署

仓库已经支持直接用 Docker Compose 运行。

```bash
cp .env.example .env
```

修改 `.env`：

```env
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=replace-with-a-long-random-secret
```

生产环境还应设置真实数据库密码和 zip 存储凭据。

启动默认 standalone 服务：

```bash
docker compose up -d --build
```

默认 stack 构建 `standalone` Docker target。这个镜像包含 Next.js 应用、PostgreSQL + pgvector 和 Redis。运行时逻辑：

- `DATABASE_URL` 为空、`localhost` 或 `127.0.0.1` 时，容器启动内置 PostgreSQL，并把 `DATABASE_URL` 指向内部服务。
- `REDIS_URL` 为空、`localhost` 或 `127.0.0.1` 时，容器启动内置 Redis，并把 `REDIS_URL` 指向内部服务。
- 如果变量指向外部主机，对应的内置服务不会启动。
- `RUN_DB_MIGRATIONS=true` 会在启动应用前执行 `prisma db push` 和 seed。

如果使用外部 PostgreSQL 和 Redis，可以使用更轻量的应用镜像：

```bash
docker compose -f docker-compose.external.yml up -d --build
```

服务说明：

| 服务 | 用途 |
| --- | --- |
| `app` | standalone 镜像，包含应用和可选内置 PostgreSQL/Redis |
| `migrate` | 仅外部 compose 使用：一次性 Prisma 初始化任务 |
| `minio` | 可选 S3 兼容存储，使用 `--profile s3` 启用 |
| `nginx` | 可选反向代理骨架 |

查看状态：

```bash
docker compose ps
docker compose logs migrate
docker compose logs -f app
```

代码或镜像变化后只重启 app：

```bash
docker compose up -d --build app
```

停止：

```bash
docker compose down
```

删除数据卷：

```bash
docker compose down -v
```

## 使用 Docker 基础设施进行本地开发

启动数据库和 Redis：

```bash
docker compose up -d postgres redis
```

初始化 schema 和分类/Agent 数据：

```bash
pnpm exec prisma db push
pnpm exec prisma db seed
```

启动应用：

```bash
pnpm dev
```

## Docker 镜像 target

Dockerfile 包含两个主要 target：

| Target | 用途 |
| --- | --- |
| `runner` | Next.js standalone 生产服务 |
| `migrator` | Prisma `db push` 和 seed |

手动构建：

```bash
docker build --target runner -t skillhub-app .
docker build --target migrator -t skillhub-migrator .
```

手动运行 migrator：

```bash
docker run --rm \
  -e DATABASE_URL=postgresql://user:password@host:5432/skillshub \
  skillhub-migrator
```

## 生产构建

```bash
pnpm build
pnpm start
```

生产环境请确认：

- `NEXTAUTH_SECRET` 足够强。
- `NEXTAUTH_URL` 是公开访问地址。
- 数据库密码不是默认值。
- GitHub 上传 token 只授予包仓库权限。
- HTTPS 在反向代理或平台层配置好。
- 管理员账号被明确管理。

## 数据库设置

同步 Prisma schema：

```bash
pnpm exec prisma db push
```

初始化分类和 Agent：

```bash
pnpm exec prisma db seed
```

seed 命令也会执行历史数据命名空间回填。旧版本升级时，请先运行 `pnpm exec prisma db push`，再运行 `pnpm exec prisma db seed`，为历史爬取 Skill 设置 `@default/skill` 命名空间，并为已有用户生成后续上传所需的不可变用户名。

也可以直接运行组合升级命令：

```bash
pnpm run db:upgrade
```

打开 Prisma Studio：

```bash
pnpm exec prisma studio
```

## 创建管理员

先注册用户，再提升角色：

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'admin@example.com';"
```

## 健康检查

```bash
docker compose ps
pnpm build
pnpm exec vitest run __tests__/skill-md-validator.test.ts
```

打开：

```text
http://localhost:3000
```

## 常见问题

### 无法连接 PostgreSQL

查看容器状态：

```bash
docker compose ps postgres
docker compose logs postgres
```

确认 `DATABASE_URL` host：

- 宿主机运行应用：`localhost`。
- Docker app 容器运行应用：`postgres`。

### zip 上传失败

检查：

- `GITHUB_SKILL_UPLOAD_REPO` 是否为 `owner/repo`。
- 仓库是否公开。
- token 是否有 `contents:write`。
- 分支是否存在。
- zip 是否包含合法 `SKILL.md`。

### 登录后无法访问控制台

用户角色可能还是 `USER`。请提升为 `DEVELOPER` 或 `ADMIN`。
