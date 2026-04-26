# Security Policy

[中文](SECURITY.zh-CN.md)

## Supported Versions

SkillsHub is currently pre-1.0 and under active development. Security fixes are handled on the main branch unless a release branch is explicitly announced.

## Reporting a Vulnerability

Please do not open a public issue for a suspected vulnerability.

Report security issues by emailing the project maintainers or by using GitHub private vulnerability reporting if it is enabled on the repository.

Include:

- Affected version or commit.
- Clear reproduction steps.
- Impact assessment.
- Any relevant logs, screenshots, or proof of concept.

We aim to acknowledge reports within 7 days.

## Security Areas

Please take extra care around:

- Authentication and authorization.
- Role checks for `DEVELOPER` and `ADMIN`.
- Zip upload validation and package storage.
- CLI installation paths and file writes.
- GitHub token handling.
- OpenAI/API key handling.
- Scraper jobs and external network requests.

## Secrets

Never commit real secrets. Use `.env.example` for placeholders and local `.env` files for real values.

If a secret is accidentally committed:

1. Revoke it immediately at the provider.
2. Rotate dependent credentials.
3. Remove it from history if necessary.
4. Document the incident in the private security report.

## Upload Security

Skill zip uploads are expected to be validated before storage. Current checks include:

- zip file extension and size limits.
- zip structure parsing.
- path traversal prevention.
- `SKILL.md` presence and format validation.
- unsupported compression method and encrypted entry rejection.
- uncompressed size limit.

If you modify upload behavior, update tests and docs together.
