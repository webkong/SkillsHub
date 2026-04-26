# Contributing

[中文](CONTRIBUTING.zh-CN.md)

Thanks for considering a contribution to SkillsHub. This project welcomes bug reports, docs improvements, tests, and focused feature work.

## Development Setup

1. Fork and clone the repository.
2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Copy environment variables:

   ```bash
   cp .env.example .env
   ```

4. Start local services:

   ```bash
   docker compose up -d postgres redis
   ```

5. Initialize the database:

   ```bash
   pnpm exec prisma db push
   pnpm exec prisma db seed
   ```

6. Start development:

   ```bash
   pnpm dev
   ```

## Branches and Commits

- Use small, focused branches.
- Prefer descriptive commit messages, for example `Add zip skill upload docs`.
- Keep unrelated formatting or refactors out of feature commits.

## Pull Requests

Before opening a pull request:

```bash
pnpm exec vitest run
pnpm build
```

If a known unrelated test fails, mention it clearly in the PR description with the command output.

A good PR includes:

- What changed.
- Why it changed.
- Screenshots or short clips for UI changes.
- Tests that were run.
- Any migration, environment, or deployment notes.

## Code Style

- TypeScript-first.
- Follow existing patterns in `app/`, `components/`, and `lib/`.
- Keep server-side domain logic in `lib/` when it is reusable.
- Keep route handlers thin: validate input, call domain logic, return a response.
- Use existing validators and helpers rather than duplicating parsing logic.

## Testing

The project uses Vitest and fast-check. Add focused tests for:

- Validation rules.
- Security-sensitive behavior.
- Data transformations.
- API contract changes.

For UI-only changes, at least run the nearest relevant test and `pnpm build`.

## Database Changes

When changing Prisma schema:

1. Update `prisma/schema.prisma`.
2. Document the migration path in the PR.
3. Update seed data or docs if setup changes.

## Security-Sensitive Changes

Changes involving auth, upload, package installation, GitHub tokens, file parsing, or security scanning should include:

- Negative test cases.
- Clear validation and failure behavior.
- No exposure of secrets in logs or client responses.

Please also read [SECURITY.md](SECURITY.md).
