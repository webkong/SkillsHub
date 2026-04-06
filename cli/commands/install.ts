import * as fs from "fs"
import * as path from "path"
import { execSync } from "child_process"
import { loadConfig, saveConfig } from "../config"
import { getAgentDir, listAgentKeys, AGENT_MAP } from "../agents"

const API_BASE = "https://api.github.com"

// ── GitHub URL parser ───────────────────────────────────────────────

interface RepoTarget {
  owner: string
  repo: string
  subPath: string // "" for root, "skills/author/name" for monorepo
}

/**
 * Resolve author/skill to a GitHub repo target.
 * 1. Try as independent repo: github.com/{author}/{skill}
 * 2. Fallback to openclaw monorepo: github.com/openclaw/skills/skills/{author}/{skill}
 */
async function resolveRepoTarget(owner: string, slug: string): Promise<RepoTarget> {
  // First try as independent repo
  const checkUrl = `${API_BASE}/repos/${owner}/${slug}`
  const res = await fetch(checkUrl, {
    headers: { "User-Agent": "skillshub-cli", Accept: "application/vnd.github.v3+json" },
  })

  if (res.ok) {
    return { owner, repo: slug, subPath: "" }
  }

  // Fallback: check openclaw/skills monorepo
  const monoUrl = `${API_BASE}/repos/openclaw/skills/contents/skills/${owner}/${slug}`
  const monoRes = await fetch(monoUrl, {
    headers: { "User-Agent": "skillshub-cli", Accept: "application/vnd.github.v3+json" },
  })

  if (monoRes.ok) {
    return { owner: "openclaw", repo: "skills", subPath: `skills/${owner}/${slug}` }
  }

  // Default: assume independent repo (will fail at download if wrong)
  return { owner, repo: slug, subPath: "" }
}

// ── Tarball download ────────────────────────────────────────────────

async function downloadViaTarball(
  target: RepoTarget,
  targetDir: string
): Promise<number> {
  const { owner, repo, subPath } = target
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

  const extracted = fs.readdirSync(tmpDir).filter(
    (f) => f !== "archive.tar.gz" && fs.statSync(path.join(tmpDir, f)).isDirectory()
  )
  if (extracted.length === 0) {
    throw new Error("No directory found in archive")
  }

  // If subPath specified, copy only that subdirectory
  let srcDir = path.join(tmpDir, extracted[0])
  if (subPath) {
    srcDir = path.join(srcDir, subPath)
    if (!fs.existsSync(srcDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
      throw new Error(`Sub-path "${subPath}" not found in archive`)
    }
  }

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
  target: RepoTarget,
  targetDir: string
): Promise<number> {
  return downloadContentsRecursive(target.owner, target.repo, targetDir, target.subPath)
}

async function downloadContentsRecursive(
  owner: string,
  repo: string,
  targetDir: string,
  subPath: string
): Promise<number> {
  const contents = await fetchGithubContents(owner, repo, subPath)
  let count = 0

  for (const item of contents) {
    const localPath = path.join(targetDir, item.name)
    if (item.type === "dir") {
      fs.mkdirSync(localPath, { recursive: true })
      count += await downloadContentsRecursive(owner, repo, localPath, item.path)
    } else if (item.type === "file" && item.download_url) {
      const content = await downloadFileContent(item.download_url)
      fs.writeFileSync(localPath, content)
      count++
    }
  }
  return count
}

// ── Combined download ───────────────────────────────────────────────

async function downloadSkillFiles(target: RepoTarget, targetDir: string): Promise<number> {
  // For monorepo subPath, prefer Contents API (avoids downloading entire large repo)
  if (target.subPath) {
    try {
      return await downloadViaContentsAPI(target, targetDir)
    } catch {
      console.log(`> Contents API failed, trying tarball...`)
      return await downloadViaTarball(target, targetDir)
    }
  }

  // For independent repos, prefer tarball
  try {
    return await downloadViaTarball(target, targetDir)
  } catch {
    console.log(`> Tarball unavailable, falling back to Contents API...`)
    return await downloadViaContentsAPI(target, targetDir)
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

  // Resolve to actual GitHub repo + subPath
  console.log(`> Resolving ${owner}/${slug}...`)
  const target = await resolveRepoTarget(owner, slug)
  if (target.subPath) {
    console.log(`> Found in monorepo: ${target.owner}/${target.repo} → ${target.subPath}`)
  }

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
    const fileCount = await downloadSkillFiles(target, skillDir)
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
      const fileCount = await downloadSkillFiles(target, skillDir)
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
