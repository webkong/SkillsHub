# skillshub CLI

[SkillsHub](https://skillshub.dev) AI Agent Skills 市场命令行工具。发现、安装和管理 AI 编程助手的 Skills。

CLI 通过 SkillsHub 安装 API 下载 zip 包。使用自己的 SkillsHub 服务或私有 npm 源时，设置 `SKILLSHUB_API_URL` 指向你的服务。

## 安装

```bash
npm install -g skillshub
```

或通过 npx 直接使用：

```bash
npx skillshub add <author/skill> --agent <agent>
```

```bash
SKILLSHUB_API_URL=https://skills.example.com npx skillshub add <author/skill>
```

## 支持的 Agent

| Agent | Key |
|-------|-----|
| Claude Code | `claude` |
| Codex CLI | `codex` |
| Gemini CLI | `gemini` |
| OpenCode | `opencode` |
| OpenClaw | `openclaw` |
| GitHub Copilot | `copilot` |
| Cursor | `cursor` |
| Windsurf | `windsurf` |
| Cline | `cline` |
| Roo Code | `roo` |
| Kiro | `kiro` |
| Junie | `junie` |
| Augment Code | `augment` |
| Warp | `warp` |
| Goose | `goose` |

## 使用方法

### 安装 Skill

```bash
# 安装到指定 agent
skillshub add pskoett/self-improving-agent --agent claude

# 安装到多个 agent
skillshub add steipete/github --agent claude,kiro,cursor

# 安装到默认目录 (~/.skillshub/skills)
skillshub add pskoett/self-improving-agent
```

> `skillshub install` 也可以使用，是 `add` 的别名。

### 卸载 Skill

```bash
skillshub uninstall pskoett/self-improving-agent
```

### 更新 Skill

```bash
skillshub update pskoett/self-improving-agent
```

### 列出已安装的 Skills

```bash
skillshub list
```

### 安装 Skill Stack

```bash
skillshub install-stack ppt-master
```

## 配置

配置文件位于 `~/.skillshub/config.json`。可通过 `SKILLSHUB_API_URL` 环境变量设置自定义 API 地址。

## 环境要求

- Node.js >= 18

## 许可证

MIT
