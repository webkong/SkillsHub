import * as fs from "fs"
import * as path from "path"

const CONFIG_DIR = path.join(
  process.env.HOME || process.env.USERPROFILE || "",
  ".skillshub"
)
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json")
const SKILLS_DIR = path.join(CONFIG_DIR, "skills")

export interface InstalledSkill {
  name: string
  version: string
  installedAt: string
}

export interface CliConfig {
  apiUrl: string
  token?: string
  skills: Record<string, InstalledSkill>
}

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

export function loadConfig(): CliConfig {
  ensureDir(CONFIG_DIR)
  ensureDir(SKILLS_DIR)

  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const raw = fs.readFileSync(CONFIG_FILE, "utf-8")
      return JSON.parse(raw)
    } catch {
      console.error("Config file corrupted, reset to defaults")
    }
  }

  const defaultConfig: CliConfig = {
    apiUrl: process.env.SKILLSHUB_API_URL || "https://skillshub.dev",
    skills: {},
  }
  saveConfig(defaultConfig)
  return defaultConfig
}

export function saveConfig(config: CliConfig) {
  ensureDir(CONFIG_DIR)
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2))
}

export function getSkillsDir() {
  ensureDir(SKILLS_DIR)
  return SKILLS_DIR
}
