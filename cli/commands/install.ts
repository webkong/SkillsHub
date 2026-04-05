import * as fs from "fs"
import * as path from "path"
import { loadConfig, saveConfig } from "../config"
import { getAgentDir, listAgentKeys, AGENT_MAP } from "../agents"

const API_BASE = "https://api.github.com"

interface GithubContent {
  name: string
  path: string
  type: "file" | "dir"
  download_url: string | null
}

async function fetchGithubContents(owner: string, repo: string, dirPath = ""): Promise<GithubContent[]> {
  const url = dirPath
    ? `${API_BASE}/repos/${owner}/${repo}/contents/${dirPath}`
    : `${API_BASE}/repos/${owner}/${repo}/contents`
  const res = await fetch(url, {
    headers: { "User-Agent": "skillshub-cli", Accept: "application/vnd.github.v3+json" },
  })
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${url}`)
  return res.json() as Promise<GithubContent[]>
}

async function downloadFile(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`下载失败: ${url}`)
  return res.text()
}

async function downloadSkillFiles(
  owner: string,
  repo: string,
  targetDir: string,
  subPath = ""
): Promise<number> {
  const contents = await fetchGithubContents(owner, repo, subPath)
  let count = 0

  for (const item of contents) {
    const localPath = path.join(targetDir, item.name)

    if (item.type === "dir") {
      fs.mkdirSync(localPath, { recursive: true })
      count += await downloadSkillFiles(owner, repo, localPath, item.path)
    } else if (item.type === "file" && item.download_url) {
      const content = await downloadFile(item.download_url)
      fs.writeFileSync(localPath, content)
      count++
    }
  }

  return count
}

export async function install(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error(`用法: skillshub install <author/skill-name> [--agent <agent>]

支持的 agent: ${listAgentKeys().join(", ")}

示例:
  skillshub install pskoett/self-improving-agent --agent claude
  skillshub install steipete/github --agent kiro`)
    process.exit(1)
  }

  // 解析 author/slug
  const parts = name.split("/")
  if (parts.length !== 2) {
    console.error("Error: 格式应为 <author>/<skill-name>，如 pskoett/self-improving-agent")
    process.exit(1)
  }
  const [owner, slug] = parts

  // 解析 --agent 参数
  const agentIdx = args.indexOf("--agent")
  const agentKey = agentIdx !== -1 ? args[agentIdx + 1] : null

  // 默认安装目录
  const defaultDir = path.join(
    process.env.HOME || process.env.USERPROFILE || "",
    ".skillshub",
    "skills"
  )

  if (!agentKey) {
    // 无 agent 参数，安装到默认目录
    const skillDir = path.join(defaultDir, slug)
    console.log(`> 安装 ${owner}/${slug} 到 ${skillDir}`)

    if (fs.existsSync(skillDir)) {
      console.log(`> ${slug} 已存在，将更新...`)
      fs.rmSync(skillDir, { recursive: true })
    }
    fs.mkdirSync(skillDir, { recursive: true })

    console.log(`> 从 GitHub 下载 ${owner}/${slug} ...`)
    const fileCount = await downloadSkillFiles(owner, slug, skillDir)
    console.log(`> 下载完成，共 ${fileCount} 个文件`)

    const config = loadConfig()
    config.skills[`${owner}/${slug}`] = {
      name: slug,
      version: "latest",
      installedAt: new Date().toISOString(),
    }
    saveConfig(config)
    console.log(`✓ 安装成功 ${owner}/${slug} → ${skillDir}`)
    return
  }

  // 支持逗号分隔的多 agent
  const agentKeys = agentKey.split(",").map((k) => k.trim()).filter(Boolean)
  const invalidKeys = agentKeys.filter((k) => !getAgentDir(k))
  if (invalidKeys.length > 0) {
    console.error(`Error: 不支持的 agent: ${invalidKeys.join(", ")}

支持的 agent: ${listAgentKeys().join(", ")}`)
    process.exit(1)
  }

  for (const key of agentKeys) {
    const agentDir = getAgentDir(key)!
    const agentInfo = AGENT_MAP.get(key)!
    const skillDir = path.join(agentDir, slug)

    console.log(`\n> 安装 ${owner}/${slug} 到 ${agentInfo.name} (${agentDir})`)

    if (fs.existsSync(skillDir)) {
      console.log(`> ${slug} 已存在，将更新...`)
      fs.rmSync(skillDir, { recursive: true })
    }

    fs.mkdirSync(skillDir, { recursive: true })

    console.log(`> 从 GitHub 下载 ${owner}/${slug} ...`)
    try {
      const fileCount = await downloadSkillFiles(owner, slug, skillDir)
      console.log(`> 下载完成，共 ${fileCount} 个文件`)
    } catch (err) {
      fs.rmSync(skillDir, { recursive: true })
      throw err
    }

    const skillMd = path.join(skillDir, "SKILL.md")
    if (!fs.existsSync(skillMd)) {
      const found = findSkillMd(skillDir)
      if (!found) console.warn("⚠ 未找到 SKILL.md 文件")
    }

    console.log(`✓ 安装成功 ${owner}/${slug} → ${skillDir}`)
  }

  // 更新本地配置
  const config = loadConfig()
  config.skills[`${owner}/${slug}`] = {
    name: slug,
    version: "latest",
    installedAt: new Date().toISOString(),
  }
  saveConfig(config)

  console.log(`\n✓ 全部安装完成`)
}

function findSkillMd(dir: string): string | null {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.isFile() && entry.name === "SKILL.md") {
      return path.join(dir, entry.name)
    }
    if (entry.isDirectory()) {
      const found = findSkillMd(path.join(dir, entry.name))
      if (found) return found
    }
  }
  return null
}
