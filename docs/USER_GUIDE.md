# User Guide

[中文](USER_GUIDE.zh-CN.md)

This guide explains how to use SkillsHub as a visitor, developer, and admin.

## Browse Skills

From the home page you can:

- Search skills by keyword.
- Browse featured skills.
- Browse hot categories.
- Browse hot downloads.
- Open a skill detail page to inspect description, category, version, install command, and package metadata.

## Register and Login

Open:

```text
/auth/register
```

Create an account with email and password. Passwords are stored as bcrypt hashes.

Login from:

```text
/auth/login
```

There is no default account created by `prisma/seed.ts`.

## Roles

SkillsHub uses three roles:

| Role | Permissions |
| --- | --- |
| `USER` | Browse, rate, favorite, subscribe |
| `DEVELOPER` | User permissions plus skill publishing and skill management |
| `ADMIN` | Developer permissions plus admin scraping and sync tools |

Newly registered users are `USER` by default.

Promote a user locally:

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'DEVELOPER' WHERE email = 'you@example.com';"
```

Promote an admin:

```bash
docker compose exec postgres psql -U skillshub -d skillshub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'you@example.com';"
```

## Publish a Skill

Open:

```text
/dashboard/skills/new
```

Before publishing, set a Skill username in `/dashboard/profile`. This creates your immutable personal namespace, so skills are addressed as `@username/skill`. You can also create Skill groups in the profile page; group-published skills use `@group/skill`.

New skills are private by default. Choose `Public` during publishing, or change visibility later from Skill Management, when you want everyone to discover and install the skill.

There are two publishing modes:

- `zip 包模式`: upload a zip package that contains a valid `SKILL.md`.
- `Monaco 编辑器模式`: write and publish `SKILL.md` in the browser.

### Zip Package Mode

The zip package must:

- Contain `SKILL.md` at the zip root, or contain exactly one top-level directory with `SKILL.md` inside it.
- Use a valid `SKILL.md` frontmatter format.
- Be 50MB or smaller.
- Avoid unsafe paths such as `../secret`.
- Avoid encrypted zip entries.

When upload succeeds:

1. SkillsHub validates the zip.
2. SkillsHub extracts and validates `SKILL.md`.
3. A Skill and initial SkillVersion are created.
4. The zip is uploaded to the configured GitHub or S3-compatible storage backend.
5. The internal package reference is stored on the active SkillVersion.
6. Install APIs resolve that reference to a direct, proxied, or presigned download URL.

To fetch install metadata with curl:

```bash
curl http://localhost:3000/api/skills/install/author/skill-slug
```

Use the returned `downloadUrl`, or run the command in `install.curl`, to download the zip package.

### Monaco Editor Mode

Open:

```text
/dashboard/skills/new/editor
```

Use the template dropdown, edit `SKILL.md`, validate, then publish.

## Manage Skills

Open:

```text
/dashboard/skills
```

From this page developers can:

- See all owned skills.
- Filter by published/draft.
- Stop publishing or republish.
- Edit a skill.

The skill detail page supports:

- Publishing status changes.
- New version submission.
- Version history.
- Rollback.
- Zip package upload for a specific version.

## Install Skills with CLI

The CLI calls `/api/skills/install/...`, then downloads the zip from the returned `downloadUrl`.

Install a skill:

```bash
skillshub add author/skill --agent claude
```

Install to multiple agents:

```bash
skillshub add author/skill --agent claude,codex,cursor
```

List installed skills:

```bash
skillshub list
```

Update:

```bash
skillshub update author/skill
```

Uninstall:

```bash
skillshub uninstall author/skill
```

Use a custom API endpoint:

```bash
SKILLSHUB_API_URL=http://localhost:3000 skillshub add author/skill
```

If the current deployment has not published a CLI package, use the curl command shown on the skill detail page to retrieve install metadata and `downloadUrl`.

## Favorites and Subscriptions

Logged-in users can favorite skills and subscribe to skills or categories where the UI exposes these actions.

## Admin Scraping

Admins can access scraping tools under:

```text
/dashboard/scrape
```

Admin tools may fetch external sources and sync GitHub metadata. Use them carefully in local development and production.
