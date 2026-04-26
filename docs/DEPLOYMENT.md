# Deployment Guide

[中文](DEPLOYMENT.zh-CN.md)

This guide covers local and production-oriented deployment for SkillsHub.

## Required Services

SkillsHub needs:

- PostgreSQL 16 with pgvector.
- Redis.
- A Next.js runtime.
- A GitHub repository or S3-compatible object storage for zip package storage.

## Environment Variables

Start from:

```bash
cp .env.example .env
```

### Database

```env
DATABASE_URL=postgresql://skillshub:skillshub123@localhost:5432/skillshub
DB_USER=skillshub
DB_PASSWORD=skillshub123
```

For Docker Compose internal networking, `DATABASE_URL` can point to `postgres`. For local app development outside Docker, point it to `localhost`.

### Redis

```env
REDIS_URL=redis://localhost:6379
```

### Auth

```env
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=replace-with-a-long-random-secret
```

Generate a local secret:

```bash
openssl rand -base64 32
```

### GitHub OAuth

```env
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
```

These are optional unless you want GitHub sign-in.

### Skill Zip Storage

Zip packages can be stored in a GitHub repository or in S3-compatible storage such as MinIO or Huawei Cloud OBS.

```env
SKILL_PACKAGE_STORAGE_PROVIDER=github
GITHUB_SKILL_UPLOAD_REPO=owner/skill-packages
GITHUB_SKILL_UPLOAD_BRANCH=main
GITHUB_SKILL_UPLOAD_BASE_PATH=skills
GITHUB_SKILL_UPLOAD_TOKEN=
```

The GitHub token needs `contents:write` permission for the target repository. Private repositories are supported; install APIs will return a SkillsHub download endpoint instead of exposing the token.

For S3-compatible storage:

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

Set `S3_PUBLIC_BASE_URL` when the bucket is public or fronted by a CDN. Without it, install APIs return a presigned download URL.

### CLI Display

Skill detail pages show CLI commands only when the deployment advertises a CLI package:

```env
NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND=npm install -g sklhub --registry https://registry.example.com
NEXT_PUBLIC_SKILLSHUB_CLI_BINARY=sklhub
NEXT_PUBLIC_APP_URL=https://skills.example.com
```

Leave `NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND` empty to show curl commands for `/api/skills/install/...` instead.

### OpenAI

```env
OPENAI_API_KEY=
```

Used for semantic search and recommendations. The app handles some embedding failures gracefully, but semantic features require this key.

## Full Docker Compose Deployment

The repository is designed to run through Docker Compose.

```bash
cp .env.example .env
```

Edit `.env`:

```env
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=replace-with-a-long-random-secret
```

For production, also set real database passwords and zip storage credentials.

Start the full stack:

```bash
docker compose up -d --build
```

Compose services:

| Service | Purpose |
| --- | --- |
| `postgres` | PostgreSQL 16 with pgvector |
| `redis` | Redis cache and rate-limit store |
| `migrate` | One-shot Prisma schema initialization and seed job |
| `app` | Next.js standalone production server |
| `minio` | Optional S3-compatible storage service |
| `nginx` | Optional reverse proxy scaffold |

Startup order:

1. `postgres` starts and passes `pg_isready`.
2. `redis` starts and passes `redis-cli ping`.
3. `migrate` runs `prisma db push` and seed scripts.
4. `app` starts after `migrate` exits successfully.

Check status:

```bash
docker compose ps
docker compose logs migrate
docker compose logs -f app
```

Restart only the app after code/image changes:

```bash
docker compose up -d --build app
```

Stop:

```bash
docker compose down
```

Remove volumes and data:

```bash
docker compose down -v
```

## Local Development with Docker Infrastructure

Start database and Redis:

```bash
docker compose up -d postgres redis
```

Initialize schema and seed categories:

```bash
pnpm exec prisma db push
pnpm exec prisma db seed
```

Run the app:

```bash
pnpm dev
```

## Docker Compose App

Build and run the app container:

```bash
docker compose up -d --build
```

Check logs:

```bash
docker compose logs -f app
```

## Production Build

```bash
pnpm build
pnpm start
```

Before production, make sure:

- `NEXTAUTH_SECRET` is strong.
- `NEXTAUTH_URL` matches the public URL.
- Database credentials are not defaults.
- GitHub upload token is scoped to only the package repository.
- HTTPS is configured at the reverse proxy or platform layer.
- Admin users are explicitly managed.

## Docker Image Targets

The Dockerfile contains two useful targets:

| Target | Purpose |
| --- | --- |
| `runner` | Production Next.js standalone server |
| `migrator` | Prisma `db push` plus seed scripts |

Build manually:

```bash
docker build --target runner -t skillhub-app .
docker build --target migrator -t skillhub-migrator .
```

Run migrator manually against an existing database:

```bash
docker run --rm \
  -e DATABASE_URL=postgresql://user:password@host:5432/skillshub \
  skillhub-migrator
```

## Database Setup

Prisma schema:

```bash
pnpm exec prisma db push
```

Seed category data:

```bash
pnpm exec prisma db seed
```

Open Prisma Studio:

```bash
pnpm exec prisma studio
```

## Create an Admin

Register a user in the app, then promote:

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'admin@example.com';"
```

## Health Checks

Basic checks:

```bash
docker compose ps
pnpm build
pnpm exec vitest run __tests__/skill-md-validator.test.ts
```

Open:

```text
http://localhost:3000
```

## Troubleshooting

### Cannot connect to PostgreSQL

Check container status:

```bash
docker compose ps postgres
docker compose logs postgres
```

Verify `DATABASE_URL` host:

- From host machine: `localhost`.
- From Docker app container: `postgres`.

### Cannot upload zip packages

Check:

- `GITHUB_SKILL_UPLOAD_REPO` is `owner/repo`.
- Repository is public.
- Token has `contents:write`.
- Branch exists.
- Zip contains valid `SKILL.md`.

### Login works but dashboard is forbidden

The user role is probably `USER`. Promote it to `DEVELOPER` or `ADMIN`.
