import * as os from "os"

export interface AgentInfo {
  name: string
  key: string
  dir: string
  color: string
}

const HOME = os.homedir()

export const AGENTS: AgentInfo[] = [
  { name: "Claude Code", key: "claude", dir: `${HOME}/.claude/skills`, color: "#6B4FBB" },
  { name: "Codex CLI", key: "codex", dir: `${HOME}/.codex/skills`, color: "#10A37F" },
  { name: "Gemini CLI", key: "gemini", dir: `${HOME}/.gemini/skills`, color: "#4285F4" },
  { name: "OpenCode", key: "opencode", dir: `${HOME}/.opencode/skills`, color: "#FF6600" },
  { name: "OpenClaw", key: "openclaw", dir: `${HOME}/.openclaw/skills`, color: "#E53935" },
  { name: "GitHub Copilot", key: "copilot", dir: `${HOME}/.copilot/skills`, color: "#000000" },
  { name: "Cursor", key: "cursor", dir: `${HOME}/.cursor/skills`, color: "#00D1FF" },
  { name: "Windsurf", key: "windsurf", dir: `${HOME}/.codeium/windsurf/skills`, color: "#09B6A2" },
  { name: "Cline", key: "cline", dir: `${HOME}/.cline/skills`, color: "#E53935" },
  { name: "Roo Code", key: "roo", dir: `${HOME}/.roo/skills`, color: "#E53935" },
  { name: "Kiro", key: "kiro", dir: `${HOME}/.kiro/skills`, color: "#FF9900" },
  { name: "Junie", key: "junie", dir: `${HOME}/.junie/skills`, color: "#6B4FBB" },
  { name: "Augment Code", key: "augment", dir: `${HOME}/.augment/skills`, color: "#E53935" },
  { name: "Warp", key: "warp", dir: `${HOME}/.warp/skills`, color: "#01A4FF" },
  { name: "Goose", key: "goose", dir: `${HOME}/.config/goose/skills`, color: "#E53935" },
]

export const AGENT_MAP = new Map(AGENTS.map((a) => [a.key, a]))

export function getAgentDir(agentKey: string): string | null {
  return AGENT_MAP.get(agentKey)?.dir || null
}

export function listAgentKeys(): string[] {
  return AGENTS.map((a) => a.key)
}
