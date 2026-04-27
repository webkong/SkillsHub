# SkillsHub

English | [中文](README.zh-CN.md)

SkillsHub is an open-source marketplace for AI Agent Skills. It helps teams and individual developers publish, discover, install, rate, and manage reusable skills for coding agents and assistant workflows.

Public repository: [github.com/webkong/SkillsHub](https://github.com/webkong/SkillsHub)

The project includes:

- A Next.js web app for browsing skills, rankings, categories, dashboards, and publishing flows.
- A Prisma/PostgreSQL data model with pgvector support for semantic search.
- A CLI package for installing skills into local agent workspaces.
- Skill authoring flows for Monaco-based `SKILL.md` editing and zip package upload.
- Basic security scanning, version history, favorites, subscriptions, stacks, and scraped skill ingestion.

## Tech Stack

- Next.js 14 App Router
- React 18
- TypeScript
- Tailwind CSS
- Prisma 6
- PostgreSQL 16 with pgvector
- Redis
- NextAuth
- Vitest and fast-check
- Docker Compose for local infrastructure

## Repository Layout

```text
app/                 Next.js routes and API handlers
components/          Shared React components
lib/                 Domain logic, actions, validators, search, auth, scraper
prisma/              Prisma schema and seed data
cli/                 skillshub CLI package
scripts/             Maintenance and data pipeline scripts
__tests__/           Unit and property tests
docs/                User, deployment, authoring, and operations docs
```

## Quick Start with Docker

This is the recommended path for self-hosting and evaluation.

```bash
cp .env.example .env
```

Edit `.env` and set at least:

```env
NEXTAUTH_SECRET=replace-with-a-random-secret
NEXTAUTH_URL=http://localhost:3000
```

Then start the standalone stack:

```bash
docker compose up -d --build
```

The default Compose stack builds one `standalone` app image. If `DATABASE_URL` and `REDIS_URL` are empty, `localhost`, or `127.0.0.1`, the container starts internal PostgreSQL with pgvector and Redis automatically, persists them in the `appdata` volume, runs Prisma initialization, and then starts Next.js.

To use external PostgreSQL/Redis instead, set external `DATABASE_URL` and `REDIS_URL`, then use the lightweight external compose file:

```bash
docker compose -f docker-compose.external.yml up -d --build
```

Open [http://localhost:3000](http://localhost:3000).

Useful Docker commands:

```bash
docker compose ps
docker compose logs -f app
docker compose down
```

## Local Development

### 1. Requirements

- Node.js 20 or newer
- pnpm 9
- Docker and Docker Compose

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

At minimum, set:

```env
DATABASE_URL=postgresql://skillshub:skillshub123@localhost:5432/skillshub
REDIS_URL=redis://localhost:6379
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=replace-with-a-random-secret
```

For zip package publishing, choose a storage provider. GitHub repositories can be public or private; S3-compatible storage also works for MinIO and Huawei Cloud OBS.

```env
SKILL_PACKAGE_STORAGE_PROVIDER=github
GITHUB_SKILL_UPLOAD_REPO=owner/skill-packages
GITHUB_SKILL_UPLOAD_BRANCH=main
GITHUB_SKILL_UPLOAD_BASE_PATH=skills
GITHUB_SKILL_UPLOAD_TOKEN=github_pat_with_contents_write

# Or use S3/OBS:
# SKILL_PACKAGE_STORAGE_PROVIDER=s3
# S3_ENDPOINT=https://obs.example.com
# S3_BUCKET=skill-packages
# S3_ACCESS_KEY_ID=...
# S3_SECRET_ACCESS_KEY=...
# S3_PUBLIC_BASE_URL=https://cdn.example.com/skill-packages
```

### 4. Start local infrastructure

```bash
docker compose up -d postgres redis
```

### 5. Initialize database

```bash
pnpm exec prisma db push
pnpm exec prisma db seed
```

`db:seed` also runs the namespace backfill for existing databases. If you upgrade an old deployment after pulling new code, run both commands once so legacy scraped skills receive the `@default/skill` namespace and published skills keep public visibility. User-uploaded skills published after the upgrade use the selected user or group namespace.

For upgrade-only runs, you can use:

```bash
pnpm run db:upgrade
```

### 6. Run the app

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Accounts and Roles

The seed script creates categories only. It does not create a default user.

Create a user from `/auth/register`, then promote it when needed:

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'you@example.com';"
```

Roles:

- `USER`: browse, rate, favorite, subscribe.
- `DEVELOPER`: publish and manage skills.
- `ADMIN`: developer permissions plus admin scraping/sync tools.

## Publishing Skills

Developers can publish skills from `/dashboard/skills/new` using either:

- `zip 包模式`: upload a zip containing a valid `SKILL.md`.
- `Monaco 编辑器模式`: edit and publish `SKILL.md` directly.

Publishing requires a Skill username in `/dashboard/profile`. Personal skills use `@username/skill`; group skills use `@group/skill`. New skills are private by default and become discoverable/installable only after their visibility is set to public.

Zip uploads are validated server-side and stored in the configured GitHub/S3-compatible backend. `SkillVersion.packageUrl` stores an internal package reference, while install APIs resolve it to a usable download URL.

Curl-friendly install metadata:

```bash
curl http://localhost:3000/api/skills/install/author/skill-slug
```

The JSON response includes `downloadUrl` and an example `install.curl` command.

If you publish the CLI to npm or a private registry, expose it in the UI:

```env
NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND=npm install -g sklhub --registry https://registry.example.com
NEXT_PUBLIC_SKILLSHUB_CLI_BINARY=sklhub
```

When `NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND` is empty, skill detail pages show the curl install API command instead.

See [docs/SKILL_AUTHORING.md](docs/SKILL_AUTHORING.md) for the `SKILL.md` format and package rules.

## CLI

The CLI lives in `cli/`.

```bash
cd cli
pnpm install
pnpm build
```

For published usage:

```bash
skillshub add author/skill --agent claude
skillshub list
skillshub update author/skill
```

The CLI installs packages through the SkillsHub install API (`/api/skills/install/...`). The API resolves GitHub, S3, OBS, or proxy-backed package storage and returns the zip `downloadUrl`.

See [cli/README.md](cli/README.md) and [cli/README_zh.md](cli/README_zh.md).

## Common Commands

```bash
# Development
pnpm dev

# Docker deployment
pnpm docker:up
pnpm docker:logs
pnpm docker:down

# Production build
pnpm build

# Tests
pnpm exec vitest run

# Prisma Studio
pnpm exec prisma studio

# Clear scraped data
docker compose exec postgres psql -U skillshub -d skillshub \
  -c 'DELETE FROM "RawSkillData"; DELETE FROM "ScrapedSkill"; DELETE FROM "ScrapeJob";'
```

## Documentation

- [User Guide](docs/USER_GUIDE.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Skill Authoring Guide](docs/SKILL_AUTHORING.md)
- [Operations Guide](docs/OPERATIONS.md)
- [Contributing](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)

## Project Status

SkillsHub is under active development. APIs, data models, and CLI behavior may change before a stable release.

## License

MIT. See [LICENSE](LICENSE).
