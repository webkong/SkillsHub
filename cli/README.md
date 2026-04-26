# skillshub CLI

Command-line tool for the [SkillsHub](https://skillshub.dev) AI Agent Skills Marketplace. Discover, install, and manage skills for your favorite AI coding agents.

The CLI installs packages through the SkillsHub install API. Set `SKILLSHUB_API_URL` to your own SkillsHub deployment when using a private service or registry.

## Installation

```bash
npm install -g skillshub
```

Or use directly with npx:

```bash
npx skillshub add <author/skill> --agent <agent>
```

```bash
SKILLSHUB_API_URL=https://skills.example.com npx skillshub add <author/skill>
```

## Supported Agents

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

## Usage

### Install a skill

```bash
# Install to a specific agent
skillshub add pskoett/self-improving-agent --agent claude

# Install to multiple agents
skillshub add steipete/github --agent claude,kiro,cursor

# Install to default directory (~/.skillshub/skills)
skillshub add pskoett/self-improving-agent
```

> `skillshub install` is also supported as an alias for `add`.

### Uninstall a skill

```bash
skillshub uninstall pskoett/self-improving-agent
```

### Update a skill

```bash
skillshub update pskoett/self-improving-agent
```

### List installed skills

```bash
skillshub list
```

### Install a skill stack

```bash
skillshub install-stack ppt-master
```

## Configuration

Config is stored at `~/.skillshub/config.json`. You can set a custom API URL via the `SKILLSHUB_API_URL` environment variable.

## Requirements

- Node.js >= 18

## License

MIT
