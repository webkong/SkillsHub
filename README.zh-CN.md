# SkillsHub

中文 | [English](README.md)

SkillsHub 是一个开源的 AI Agent Skills 市场，用于发布、发现、安装、评分和管理可复用的 Agent 技能。

公开仓库：[github.com/webkong/SkillsHub](https://github.com/webkong/SkillsHub)

项目包含：

- 用于浏览、排行、分类、控制台和发布流程的 Next.js Web 应用。
- 基于 Prisma/PostgreSQL 的数据模型，并支持 pgvector 语义搜索。
- 用于把 Skill 安装到本地 Agent 工作区的 CLI。
- 支持 Monaco 编辑器和 zip 包上传的 Skill 发布流程。
- 基础安全扫描、版本管理、收藏、订阅、Skill Stack 和爬取数据导入能力。

## 技术栈

- Next.js 14 App Router
- React 18
- TypeScript
- Tailwind CSS
- Prisma 6
- PostgreSQL 16 + pgvector
- Redis
- NextAuth
- Vitest 和 fast-check
- Docker Compose

## 目录结构

```text
app/                 Next.js 页面和 API 路由
components/          共享 React 组件
lib/                 领域逻辑、actions、校验器、搜索、认证、爬虫
prisma/              Prisma schema 和种子数据
cli/                 skillshub CLI 包
scripts/             运维和数据流水线脚本
__tests__/           单元测试和性质测试
docs/                用户、部署、作者和运维文档
```

## 使用 Docker 快速启动

这是自托管和试用推荐方式。

```bash
cp .env.example .env
```

至少修改：

```env
NEXTAUTH_SECRET=replace-with-a-random-secret
NEXTAUTH_URL=http://localhost:3000
```

启动 standalone 服务：

```bash
docker compose up -d --build
```

默认 Compose 会构建一个 `standalone` 应用镜像。`DATABASE_URL` 和 `REDIS_URL` 为空、`localhost` 或 `127.0.0.1` 时，容器会自动启动内置 PostgreSQL + pgvector 和 Redis，数据持久化到 `appdata` volume，并在启动应用前执行 Prisma 初始化。

如果使用外部 PostgreSQL/Redis，设置外部 `DATABASE_URL` 和 `REDIS_URL`，再使用轻量外部 compose 文件：

```bash
docker compose -f docker-compose.external.yml up -d --build
```

打开 [http://localhost:3000](http://localhost:3000)。

常用 Docker 命令：

```bash
docker compose ps
docker compose logs -f app
docker compose down
```

## 本地开发

### 1. 环境要求

- Node.js 20 或更新版本
- pnpm 9
- Docker 和 Docker Compose

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

```bash
cp .env.example .env
```

至少设置：

```env
DATABASE_URL=postgresql://skillshub:skillshub123@localhost:5432/skillshub
REDIS_URL=redis://localhost:6379
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=replace-with-a-random-secret
```

如果需要 zip 包发布，选择一个存储后端。GitHub 仓库可以是公开或私有仓库；S3 兼容存储也可用于 MinIO / 华为云 OBS。

```env
SKILL_PACKAGE_STORAGE_PROVIDER=github
GITHUB_SKILL_UPLOAD_REPO=owner/skill-packages
GITHUB_SKILL_UPLOAD_BRANCH=main
GITHUB_SKILL_UPLOAD_BASE_PATH=skills
GITHUB_SKILL_UPLOAD_TOKEN=github_pat_with_contents_write

# 或使用 S3/OBS：
# SKILL_PACKAGE_STORAGE_PROVIDER=s3
# S3_ENDPOINT=https://obs.example.com
# S3_BUCKET=skill-packages
# S3_ACCESS_KEY_ID=...
# S3_SECRET_ACCESS_KEY=...
# S3_PUBLIC_BASE_URL=https://cdn.example.com/skill-packages
```

### 4. 启动基础设施

```bash
docker compose up -d postgres redis
```

### 5. 初始化数据库

```bash
pnpm exec prisma db push
pnpm exec prisma db seed
```

`db:seed` 会同时执行旧数据命名空间回填。旧版本升级后请运行这两个命令一次，让历史爬取 Skill 获得 `@default/skill` 路径，并保持已发布 Skill 的公开可见状态。升级后用户上传的新 Skill 才会进入所选用户或分组 namespace。

如果只是升级旧数据库，也可以直接执行：

```bash
pnpm run db:upgrade
```

### 6. 启动应用

```bash
pnpm dev
```

打开 [http://localhost:3000](http://localhost:3000)。

## 账号和角色

seed 脚本只创建分类和 Agent 数据，不创建默认用户。

先在 `/auth/register` 注册账号，再按需提升角色：

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'you@example.com';"
```

角色：

- `USER`：浏览、评分、收藏、订阅。
- `DEVELOPER`：发布和管理 Skill。
- `ADMIN`：开发者权限 + 管理爬取/同步工具。

## 发布 Skill

开发者从 `/dashboard/skills/new` 发布 Skill，支持两种模式：

- `zip 包模式`：上传包含合法 `SKILL.md` 的 zip 包。
- `Monaco 编辑器模式`：直接在浏览器中编辑并发布 `SKILL.md`。

发布前必须在 `/dashboard/profile` 设置 Skill 路径用户名。个人发布路径为 `@username/skill`，分组发布路径为 `@group/skill`。新 Skill 默认私有，只有设为公开后才会被其他用户发现和安装。

zip 包会在服务端校验，并保存到配置的 GitHub/S3 兼容存储后端。`SkillVersion.packageUrl` 保存内部包引用，安装 API 会按存储方式解析出可用的下载地址。

通过 curl 获取安装信息：

```bash
curl http://localhost:3000/api/skills/install/author/skill-slug
```

返回 JSON 包含 `downloadUrl` 和示例 `install.curl` 命令。

如果你把 CLI 发布到了 npm 或自己的私服，可以在界面中开启 CLI 安装提示：

```env
NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND=npm install -g sklhub --registry https://registry.example.com
NEXT_PUBLIC_SKILLSHUB_CLI_BINARY=sklhub
```

`NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND` 为空时，Skill 详情页会显示 curl 调用安装 API 的命令。

详见 [docs/SKILL_AUTHORING.zh-CN.md](docs/SKILL_AUTHORING.zh-CN.md)。

## CLI

CLI 位于 `cli/`。

```bash
cd cli
pnpm install
pnpm build
```

使用示例：

```bash
skillshub add author/skill --agent claude
skillshub list
skillshub update author/skill
```

CLI 通过 SkillsHub 安装 API（`/api/skills/install/...`）安装包。API 会根据 GitHub、S3、OBS 或服务代理等存储方式解析并返回 zip `downloadUrl`。

详见 [cli/README_zh.md](cli/README_zh.md)。

## 常用命令

```bash
# 开发
pnpm dev

# Docker 部署
pnpm docker:up
pnpm docker:logs
pnpm docker:down

# 生产构建
pnpm build

# 测试
pnpm exec vitest run

# Prisma Studio
pnpm exec prisma studio

# 清理爬取数据
docker compose exec postgres psql -U skillshub -d skillshub \
  -c 'DELETE FROM "RawSkillData"; DELETE FROM "ScrapedSkill"; DELETE FROM "ScrapeJob";'
```

## 文档

- [用户指南](docs/USER_GUIDE.zh-CN.md)
- [部署指南](docs/DEPLOYMENT.zh-CN.md)
- [Skill 作者指南](docs/SKILL_AUTHORING.zh-CN.md)
- [运维指南](docs/OPERATIONS.zh-CN.md)
- [贡献指南](CONTRIBUTING.zh-CN.md)
- [安全策略](SECURITY.zh-CN.md)

## 项目状态

SkillsHub 正在活跃开发中。1.0 稳定版之前，API、数据模型和 CLI 行为可能发生变化。

## 许可证

MIT，见 [LICENSE](LICENSE)。
