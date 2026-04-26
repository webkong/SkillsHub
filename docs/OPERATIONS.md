# Operations Guide

[中文](OPERATIONS.zh-CN.md)

This document collects common maintenance tasks for local and self-hosted SkillsHub instances.

## Inspect Services

```bash
docker compose ps
docker compose logs migrate
docker compose logs -f postgres
docker compose logs -f redis
docker compose logs -f app
```

## Start and Stop the Stack

```bash
docker compose up -d --build
docker compose down
```

The `migrate` service is a one-shot job. It should show an exited success state after schema initialization and seed data are complete.

Re-run initialization manually:

```bash
docker compose run --rm migrate
```

## Query Users

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c 'SELECT id, email, name, role, "createdAt", "updatedAt" FROM "User" ORDER BY "createdAt" DESC;'
```

Passwords are bcrypt hashes. You cannot recover plaintext passwords from the database.

## Reset a User Password

Generate a bcrypt hash:

```bash
node -e "const bcrypt=require('bcryptjs'); bcrypt.hash('new-password', 10).then(console.log)"
```

Update the user:

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET password = '<bcrypt-hash>', \"updatedAt\" = NOW() WHERE email = 'user@example.com';"
```

## Promote a User

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'user@example.com';"
```

Use `DEVELOPER` for skill publishing without admin scraper access.

## Clear Scraped Data

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c 'DELETE FROM "RawSkillData"; DELETE FROM "ScrapedSkill"; DELETE FROM "ScrapeJob";'
```

## Backup Database

The repository includes:

```text
scripts/backup-db.sh
```

For a simple manual dump:

```bash
docker compose exec -T postgres pg_dump -U skillshub -d skillshub > backup.sql
```

Restore:

```bash
docker compose exec -T postgres psql -U skillshub -d skillshub < backup.sql
```

## Prisma Studio

```bash
pnpm exec prisma studio
```

## Refresh GitHub Metadata

Admin route:

```bash
curl -X POST http://localhost:3000/api/admin/scrape/github-sync
```

You must be authenticated as `ADMIN` when using the UI route. For scripts or protected deployments, add your own operational auth wrapper.

## Run Data Pipeline

```bash
scripts/pipeline.sh
```

Read the script before running it in production. It may fetch external sources, update scraped skills, and run GitHub sync.

## Common Checks Before Release

```bash
pnpm build
pnpm exec vitest run
git status --short
```

Also verify:

- `.env.example` is up to date.
- No secrets are committed.
- Prisma schema changes are documented.
- Zip upload storage is configured.
