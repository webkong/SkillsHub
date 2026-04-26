# 用户指南

本文说明访客、开发者和管理员如何使用 SkillsHub。

## 浏览 Skill

在首页你可以：

- 按关键词搜索 Skill。
- 浏览精选推荐。
- 浏览热门分类。
- 浏览热门下载。
- 打开 Skill 详情页，查看描述、分类、版本、安装命令和包信息。

## 注册和登录

打开：

```text
/auth/register
```

使用邮箱和密码创建账号。密码会以 bcrypt hash 的形式保存。

登录地址：

```text
/auth/login
```

`prisma/seed.ts` 不会创建默认账号。

## 角色

SkillsHub 有三种角色：

| 角色 | 权限 |
| --- | --- |
| `USER` | 浏览、评分、收藏、订阅 |
| `DEVELOPER` | 用户权限 + Skill 发布和管理 |
| `ADMIN` | 开发者权限 + 管理爬取和同步工具 |

新注册用户默认为 `USER`。

本地提升为开发者：

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'DEVELOPER' WHERE email = 'you@example.com';"
```

提升为管理员：

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'you@example.com';"
```

## 发布 Skill

打开：

```text
/dashboard/skills/new
```

发布前需要先在 `/dashboard/profile` 设置 Skill 路径用户名。用户名会成为个人命名空间，路径形如 `@username/skill`，设置后不可修改。也可以在用户设置中创建 Skill 分组，分组发布的路径形如 `@group/skill`。

新发布的 Skill 默认是私有。只有选择“公开”，或后续在 Skill 管理中切换为公开，其他用户才可以发现和安装。

有两种发布模式：

- `zip 包模式`：上传包含合法 `SKILL.md` 的 zip 包。
- `Monaco 编辑器模式`：直接在浏览器里编辑并发布 `SKILL.md`。

### zip 包模式

zip 包必须：

- 在根目录包含 `SKILL.md`，或只有一个顶层目录且其中包含 `SKILL.md`。
- 使用合法的 `SKILL.md` frontmatter。
- 文件大小不超过 50MB。
- 不包含 `../secret` 这类不安全路径。
- 不包含加密 zip 条目。

上传成功后：

1. SkillsHub 校验 zip。
2. 提取并校验 `SKILL.md`。
3. 创建 Skill 和初始 SkillVersion。
4. 将 zip 上传到配置的 GitHub 或 S3 兼容存储后端。
5. 将内部包引用写入当前 SkillVersion。
6. 安装 API 会把该引用解析为直接下载、服务代理下载或预签名下载地址。

通过 curl 获取安装信息：

```bash
curl http://localhost:3000/api/skills/install/author/skill-slug
```

返回结果中的 `downloadUrl` 是 zip 下载地址，也可以直接执行 `install.curl` 中的示例命令。

### Monaco 编辑器模式

打开：

```text
/dashboard/skills/new/editor
```

可以选择模板、编辑 `SKILL.md`、校验并发布。

## 管理 Skill

打开：

```text
/dashboard/skills
```

开发者可以：

- 查看自己发布的 Skill。
- 按已发布/草稿过滤。
- 停止发布或重新发布。
- 编辑 Skill。

Skill 详情页支持：

- 修改发布状态。
- 提交新版本。
- 查看版本历史。
- 回滚版本。
- 为指定版本上传 zip 包。

## 使用 CLI 安装 Skill

CLI 会调用 `/api/skills/install/...`，再根据返回的 `downloadUrl` 下载 zip 包。

安装 Skill：

```bash
skillshub add author/skill --agent claude
```

安装到多个 Agent：

```bash
skillshub add author/skill --agent claude,codex,cursor
```

查看已安装 Skill：

```bash
skillshub list
```

更新：

```bash
skillshub update author/skill
```

卸载：

```bash
skillshub uninstall author/skill
```

使用自定义 API 地址：

```bash
SKILLSHUB_API_URL=http://localhost:3000 skillshub add author/skill
```

如果当前部署没有发布 CLI 包，Skill 详情页会显示 curl 命令，用来获取安装信息和 `downloadUrl`。

## 收藏和订阅

登录用户可以在界面支持的位置收藏 Skill，或订阅 Skill/分类。

## 管理员爬取工具

管理员可以访问：

```text
/dashboard/scrape
```

管理员工具可能会访问外部来源并同步 GitHub 信息。在本地和生产环境中都应谨慎使用。
