# Skill Authoring Guide

[中文](SKILL_AUTHORING.zh-CN.md)

SkillsHub skills are described by a `SKILL.md` file. A skill can also be packaged as a zip bundle that contains `SKILL.md` and supporting files.

## Minimal `SKILL.md`

```markdown
---
name: my-skill
version: 1.0.0
description: A short description of the skill
author: your-name
category: coding
---

# My Skill

Describe what the skill does, when to use it, and any setup required.
```

## Frontmatter Fields

| Field | Required | Example | Notes |
| --- | --- | --- | --- |
| `name` | Yes | `my-skill` | Letters, numbers, `_`, and `-` only |
| `version` | Yes | `1.0.0` | Must be `MAJOR.MINOR.PATCH` |
| `description` | Yes | `Generate release notes` | Short summary |
| `author` | Yes | `alice` | Display author |
| `category` | Yes | `coding` | Category slug |
| `supportedAgents` | No | `[CLAUDE, CODEX]` | Optional supported agent list. Omit it for a universal skill. |

Optional supported agent values:

- `CLAUDE`
- `CODEX`
- `GEMINI`
- `COPILOT`
- `CUSTOM`

## Body Content

The body after frontmatter should explain:

- What the skill does.
- When to use it.
- Inputs and outputs.
- Dependencies.
- Example prompts or commands.
- Safety notes if the skill touches files, credentials, or external services.

## Recommended Structure

```markdown
---
name: release-notes
version: 1.0.0
description: Draft release notes from git history
author: alice
category: coding
supportedAgents: [CLAUDE, CODEX]
---

# Release Notes

## Purpose

Use this skill to draft release notes from recent commits and merged PRs.

## Workflow

1. Inspect recent commits.
2. Group changes by user-facing impact.
3. Draft concise release notes.

## Requirements

- Git repository access.
- Optional GitHub CLI for PR metadata.

## Example

Draft release notes for the changes since v1.2.0.
```

## Zip Package Rules

Zip packages must follow one of these layouts:

```text
SKILL.md
README.md
scripts/helper.ts
```

or:

```text
my-skill/
  SKILL.md
  README.md
  scripts/helper.ts
```

Validation rejects:

- Missing `SKILL.md`.
- Multiple unrelated top-level directories when no root `SKILL.md` exists.
- Paths that traverse outside the package, such as `../file`.
- Absolute paths.
- Encrypted zip entries.
- Unsupported compression methods.
- Oversized packages.

Limits:

- Uploaded zip: 50MB.
- Uncompressed content: 100MB.
- `SKILL.md`: 1MB.

## Versioning

Use semantic versioning:

```text
MAJOR.MINOR.PATCH
```

Examples:

- `1.0.0`
- `1.2.3`
- `2.0.0`

When submitting a new version for an existing skill, the version must be unique for that skill.

## Security Review

SkillsHub performs basic security scanning and blocks high-risk submissions. Avoid:

- `eval`.
- `child_process`.
- Shell execution.
- Dynamic imports that assemble paths from user input.
- Hardcoded secrets.
- Direct IP callbacks.

If your skill needs sensitive capabilities, document why and how users can configure it safely.

## Publishing Modes

### Zip Package Mode

Use `/dashboard/skills/new` and upload a zip bundle. This is the default publishing mode.

### Monaco Editor Mode

Use `/dashboard/skills/new/editor` to write `SKILL.md` directly in the browser.

## Common Validation Errors

### Missing frontmatter

Add the `---` block at the top of `SKILL.md`.

### Invalid version

Use `1.0.0`, not `v1`, `latest`, or `1.0`.

### Invalid agent

Use uppercase supported values, such as `CLAUDE` or `CODEX`.

### Empty body

Add documentation after the frontmatter.
