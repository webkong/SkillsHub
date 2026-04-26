# 运维指南

本文收集 SkillsHub 本地和自托管实例的常用维护命令。

## 查看服务

```bash
docker compose ps
docker compose logs migrate
docker compose logs -f postgres
docker compose logs -f redis
docker compose logs -f app
```

## 启停服务

```bash
docker compose up -d --build
docker compose down
```

`migrate` 是一次性任务。schema 初始化和 seed 完成后，它应该以成功状态退出。

手动重新运行初始化：

```bash
docker compose run --rm migrate
```

## 查询用户

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c 'SELECT id, email, name, role, "createdAt", "updatedAt" FROM "User" ORDER BY "createdAt" DESC;'
```

密码是 bcrypt hash，无法从数据库反推出明文密码。

## 重置用户密码

生成 bcrypt hash：

```bash
node -e "const bcrypt=require('bcryptjs'); bcrypt.hash('new-password', 10).then(console.log)"
```

更新用户：

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET password = '<bcrypt-hash>', \"updatedAt\" = NOW() WHERE email = 'user@example.com';"
```

## 提升用户角色

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'user@example.com';"
```

如果只需要发布 Skill，不需要管理员爬取权限，可以使用 `DEVELOPER`。

## 清理爬取数据

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c 'DELETE FROM "RawSkillData"; DELETE FROM "ScrapedSkill"; DELETE FROM "ScrapeJob";'
```

## 备份数据库

仓库包含：

```text
scripts/backup-db.sh
```

简单手动备份：

```bash
docker compose exec -T postgres pg_dump -U skillshub -d skillshub > backup.sql
```

恢复：

```bash
docker compose exec -T postgres psql -U skillshub -d skillshub < backup.sql
```

## Prisma Studio

```bash
pnpm exec prisma studio
```

## 刷新 GitHub 元数据

管理员路由：

```bash
curl -X POST http://localhost:3000/api/admin/scrape/github-sync
```

通过 UI 使用时需要以 `ADMIN` 身份登录。脚本或生产环境建议额外加运维侧鉴权。

## 运行数据流水线

```bash
scripts/pipeline.sh
```

生产环境运行前请先阅读脚本。它可能访问外部来源、更新爬取 Skill，并执行 GitHub 同步。

## 发布前检查

```bash
pnpm build
pnpm exec vitest run
git status --short
```

同时确认：

- `.env.example` 已更新。
- 没有提交真实密钥。
- Prisma schema 变化已记录。
- zip 上传存储已配置。
