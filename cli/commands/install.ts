import * as fs from "fs"
import * as path from "path"
import { execSync } from "child_process"
import { loadConfig, saveConfig } from "../config"
import { getAgentDir, listAgentKeys, AGENT_MAP } from "../agents"

const API_BASE = "https://api.github.com"

// ── Tarball download (primary) ──────────────────────────────────────

async function downloadViaTarball(
  owner: string,
  repo: string,
  targetDir: string
): Promise<number> {
  const branches = ["main", "master"]
  let tarBuffer: Buffer | null = null

  for (const branch of branches) {
    const url = `https://github.com/${owner}/${repo}/archive/refs/heads/${branch}.tar.gz`
    const res = await fetch(url, {
      headers: { "User-Agent": "skillshub-cli" },
      redirect: "follow",
    })
    if (res.ok) {
      tarBuffer = Buffer.from(await res.arrayBuffer())
      break
    }
  }

  if (!tarBuffer) {
    throw new Error("Tarball download failed for all branches")
  }

  const tmpDir = path.join(targetDir, "__tmp_tar__")
  const tmpFile = path.join(tmpDir, "archive.tar.gz")
  fs.mkdirSync(tmpDir, { recursive: true })
  fs.writeFileSync(tmpFile, tarBuffer)

  try {
    execSync(`tar -xzf "${tmpFile}" -C "${tmpDir}"`, { stdio: "ignore" })
  } catch {
    throw new Error("tar extraction failed")
  }

  // Find the extracted root directory (e.g. repo-main/)
  const extracted = fs.readdirSync(tmpDir).filter(
    (f) => f !== "archive.tar.gz" && fs.statSync(path.join(tmpDir, f)).isDirectory()
  )
  if (extracted.length === 0) {
    throw new Error("No directory found in archive")
  }

  const srcDir = path.join(tmpDir, extracted[0])
  const count = copyDir(srcDir, targetDir)

  fs.rmSync(tmpDir, { recursive: true, force: true })
  return count
}

function copyDir(src: string, dest: string): number {
  let count = 0
  const entries = fs.readdirSync(src, { withFileTypes: true })
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true })
      count += copyDir(srcPath, destPath)
    } else {
      fs.copyFileSync(srcPath, destPath)
      count++
    }
  }
  return count
}

// ── Contents API download (fallback) ────────────────────────────────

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

async function downloadFileContent(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed: ${url}`)
  return res.text()
}

async function downloadViaContentsAPI(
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
      count += await downloadViaContentsAPI(owner, repo, localPath, item.path)
    } else if (item.type === "file" && item.download_url) {
      const content = await downloadFileContent(item.download_url)
      fs.writeFileSync(localPath, content)
      count++
    }
  }

  return count
}

// ── Combined download: tarball first, fallback to Contents API ──────

async function downloadSkillFiles(
  owner: string,
  repo: string,
  targetDir: string
): Promise<number> {
  try {
    return await downloadViaTarball(owner, repo, targetDir)
  } catch {
    console.log(`> Tarball unavailable, falling back to Contents API...`)
    return await downloadViaContentsAPI(owner, repo, targetDir)
  }
}

// ── Install command ─────────────────────────────────────────────────

export async function install(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error(`Usage: skillshub add <author/skill-name> [--agent <agent>]

Supported agents: ${listAgentKeys().join(", ")}

Examples:
  skillshub add pskoett/self-improving-agent --agent claude
  skillshub add steipete/github --agent kiro`)
    process.exit(1)
  }

  const parts = name.split("/")
  if (parts.length !== 2) {
    console.error("Error: Format should be <author>/<skill-name>, e.g. pskoett/self-improving-agent")
    process.exit(1)
  }
  const [owner, slug] = parts

  const agentIdx = args.indexOf("--agent")
  const agentKey = agentIdx !== -1 ? args[agentIdx + 1] : null

  const defaultDir = path.join(
    process.env.HOME || process.env.USERPROFILE || "",
    ".skillshub",
    "skills"
  )

  if (!agentKey) {
    const skillDir = path.join(defaultDir, slug)
    console.log(`> Installing ${owner}/${slug} to ${skillDir}`)

    if (fs.existsSync(skillDir)) {
      console.log(`> ${slug} already exists, updating...`)
      fs.rmSync(skillDir, { recursive: true })
    }
    fs.mkdirSync(skillDir, { recursive: true })

    console.log(`> Downloading ${owner}/${slug} from GitHub...`)
    const fileCount = await downloadSkillFiles(owner, slug, skillDir)
    console.log(`> Download complete, ${fileCount} files`)

    const config = loadConfig()
    config.skills[`${owner}/${slug}`] = {
      name: slug,
      version: "latest",
      installedAt: new Date().toISOString(),
    }
    saveConfig(config)
    console.log(`✓ Installed ${owner}/${slug} → ${skillDir}`)
    return
  }

  const agentKeys = agentKey.split(",").map((k) => k.trim()).filter(Boolean)
  const invalidKeys = agentKeys.filter((k) => !getAgentDir(k))
  if (invalidKeys.length > 0) {
    console.error(`Error: Unsupported agent: ${invalidKeys.join(", ")}

Supported agents: ${listAgentKeys().join(", ")}`)
    process.exit(1)
  }

  for (const key of agentKeys) {
    const agentDir = getAgentDir(key)!
    const agentInfo = AGENT_MAP.get(key)!
    const skillDir = path.join(agentDir, slug)

    console.log(`\n> Installing ${owner}/${slug} to ${agentInfo.name} (${agentDir})`)

    if (fs.existsSync(skillDir)) {
      console.log(`> ${slug} already exists, updating...`)
      fs.rmSync(skillDir, { recursive: true })
    }

    fs.mkdirSync(skillDir, { recursive: true })

    console.log(`> Downloading ${owner}/${slug} from GitHub...`)
    try {
      const fileCount = await downloadSkillFiles(owner, slug, skillDir)
      console.log(`> Download complete, ${fileCount} files`)
    } catch (err) {
      fs.rmSync(skillDir, { recursive: true })
      throw err
    }

    const skillMd = path.join(skillDir, "SKILL.md")
    if (!fs.existsSync(skillMd)) {
      const found = findSkillMd(skillDir)
      if (!found) console.warn("⚠ SKILL.md not found")
    }

    console.log(`✓ Installed ${owner}/${slug} → ${skillDir}`)
  }

  const config = loadConfig()
  config.skills[`${owner}/${slug}`] = {
    name: slug,
    version: "latest",
    installedAt: new Date().toISOString(),
  }
  saveConfig(config)

  console.log(`\n✓ All installations complete`)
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
