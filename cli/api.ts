import { loadConfig } from "./config"

const MAX_RETRIES = 3
const RETRY_DELAY = 1000

export interface SkillInfo {
  id: string
  name: string
  slug: string
  version: string
  content?: string
  packageUrl?: string
  downloadUrl?: string
  storageProvider?: string
  author?: string
  githubUrl?: string
}

export interface StackInfo {
  id: string
  name: string
  slug: string
  items: { skillId: string; skillName: string; version: string }[]
}

async function fetchWithRetry(url: string, retries = MAX_RETRIES): Promise<Response> {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url)
      if (res.ok) return res
      if (res.status >= 500 && i < retries - 1) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY * (i + 1)))
        continue
      }
      throw new Error(`HTTP ${res.status}: ${res.statusText}`)
    } catch (err) {
      if (i === retries - 1) throw err
      await new Promise((r) => setTimeout(r, RETRY_DELAY * (i + 1)))
    }
  }
  throw new Error("Network connection failed")
}

export async function fetchSkillInfo(
  name: string,
  version?: string
): Promise<SkillInfo> {
  const config = loadConfig()
  const url = version
    ? `${config.apiUrl}/api/skills/install/${name}/${version}`
    : `${config.apiUrl}/api/skills/install/${name}`
  const res = await fetchWithRetry(url)
  return res.json() as Promise<SkillInfo>
}

export async function fetchStackInfo(slug: string): Promise<StackInfo> {
  const config = loadConfig()
  const url = `${config.apiUrl}/api/cli/stack/${slug}`
  const res = await fetchWithRetry(url)
  return res.json() as Promise<StackInfo>
}
