# Skill 作者指南

SkillsHub 使用 `SKILL.md` 描述一个 Skill。Skill 也可以打包为包含 `SKILL.md` 和辅助文件的 zip 包。

## 最小 `SKILL.md`

```markdown
---
name: my-skill
version: 1.0.0
description: A short description of the skill
author: your-name
category: coding
supportedAgents: [CLAUDE, CODEX]
---

# My Skill

Describe what the skill does, when to use it, and any setup required.
```

## 必填 frontmatter

| 字段 | 必填 | 示例 | 说明 |
| --- | --- | --- | --- |
| `name` | 是 | `my-skill` | 只能包含字母、数字、`_`、`-` |
| `version` | 是 | `1.0.0` | 必须是 `MAJOR.MINOR.PATCH` |
| `description` | 是 | `Generate release notes` | 简短描述 |
| `author` | 是 | `alice` | 展示作者 |
| `category` | 是 | `coding` | 分类 slug |
| `supportedAgents` | 是 | `[CLAUDE, CODEX]` | 支持的 Agent |

支持的 Agent 值：

- `CLAUDE`
- `CODEX`
- `GEMINI`
- `COPILOT`
- `CUSTOM`

## 正文内容

frontmatter 后的正文建议说明：

- Skill 做什么。
- 什么时候使用。
- 输入和输出。
- 依赖。
- 示例 prompt 或命令。
- 如果会访问文件、凭据或外部服务，需要写安全说明。

## 推荐结构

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

## zip 包规则

zip 包支持两种结构：

```text
SKILL.md
README.md
scripts/helper.ts
```

或：

```text
my-skill/
  SKILL.md
  README.md
  scripts/helper.ts
```

校验会拒绝：

- 缺少 `SKILL.md`。
- 根目录没有 `SKILL.md` 且存在多个无关顶层目录。
- `../file` 这类路径穿越。
- 绝对路径。
- 加密 zip 条目。
- 不支持的压缩方法。
- 超过大小限制的包。

限制：

- 上传 zip：50MB。
- 解压后内容：100MB。
- `SKILL.md`：1MB。

## 版本号

使用语义版本：

```text
MAJOR.MINOR.PATCH
```

示例：

- `1.0.0`
- `1.2.3`
- `2.0.0`

为已有 Skill 提交新版本时，版本号不能重复。

## 安全检查

SkillsHub 会执行基础安全扫描，并阻止高风险提交。请避免：

- `eval`。
- `child_process`。
- shell 执行。
- 用用户输入拼接路径的动态 import。
- 硬编码密钥。
- 直接 IP 回连。

如果 Skill 确实需要敏感能力，请说明原因和安全配置方式。

## 发布模式

### zip 包模式

访问 `/dashboard/skills/new` 上传 zip 包。这是默认发布模式。

### Monaco 编辑器模式

访问 `/dashboard/skills/new/editor` 在浏览器中编写 `SKILL.md`。

## 常见校验错误

### 缺少 frontmatter

请在 `SKILL.md` 顶部添加 `---` 包裹的 frontmatter。

### 版本号无效

使用 `1.0.0`，不要使用 `v1`、`latest` 或 `1.0`。

### Agent 无效

使用大写支持值，例如 `CLAUDE` 或 `CODEX`。

### 正文为空

frontmatter 后需要补充说明文档。
