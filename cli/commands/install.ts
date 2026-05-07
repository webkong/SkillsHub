import * as fs from "fs"
import * as path from "path"
import { execFileSync, execSync } from "child_process"
import { loadConfig, saveConfig } from "../config"
import { getAgentDir, listAgentKeys, AGENT_MAP } from "../agents"
import { fetchSkillInfo, type SkillInfo } from "../api"

const API_BASE = "https://api.github.com"

// ── GitHub URL parser ───────────────────────────────────────────────

interface RepoTarget {
  owner: string
  repo: string
  subPath: string // "" for root, "skills/author/name" for monorepo
}

/**
 * 从完整的 GitHub URL 解析出 owner/repo/subPath
 * 支持格式:
 *   https://github.com/owner/repo
 *   https://github.com/owner/repo/tree/main/path/to/skill
 */
function parseGithubUrl(url: string): RepoTarget | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/)
  if (!m) return null
  const owner = m[1]
  const repo = m[2].replace(/\.git$/, "")
  const treePath = url.match(/\/tree\/(?:main|master)\/(.+)$/)
  const subPath = treePath ? treePath[1] : ""
  return { owner, repo, subPath }
}

/**
 * Resolve author/skill to a GitHub repo target.
 * 1. Try SkillsHub API to get the actual githubUrl
 * 2. Try as independent repo: github.com/{author}/{skill}
 * 3. Fallback to openclaw monorepo: github.com/openclaw/skills/skills/{author}/{skill}
 */
async function resolveRepoTarget(owner: string, slug: string): Promise<RepoTarget> {
  // First try SkillsHub API to get the real githubUrl
  try {
    const info = await fetchSkillInfo(`${owner}/${slug}`)
    if (info.githubUrl) {
      const parsed = parseGithubUrl(info.githubUrl)
      if (parsed) {
        console.log(`> Resolved via API: ${info.githubUrl}`)
        return parsed
      }
    }
  } catch {
    // API unavailable, fall through to GitHub detection
  }

  // Try as independent repo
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
    process.stdout.write(`  ↓ Downloading tarball (${branch})...`)
    const res = await fetch(url, {
      headers: { "User-Agent": "skillshub-cli" },
      redirect: "follow",
    })
    if (res.ok) {
      tarBuffer = Buffer.from(await res.arrayBuffer())
      const sizeMB = (tarBuffer.length / 1024 / 1024).toFixed(1)
      process.stdout.write(` ${sizeMB}MB\n`)
      break
    }
    process.stdout.write(` not found\n`)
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
  const counter = { current: 0 }
  const count = await downloadContentsRecursive(target.owner, target.repo, targetDir, target.subPath, counter)
  clearProgress()
  return count
}

function showProgress(current: number, fileName: string) {
  const msg = `  ↓ [${current}] ${fileName}`
  process.stdout.write(`\r${msg.padEnd(60)}`)
}

function clearProgress() {
  process.stdout.write("\r" + " ".repeat(60) + "\r")
}

async function downloadContentsRecursive(
  owner: string,
  repo: string,
  targetDir: string,
  subPath: string,
  counter: { current: number }
): Promise<number> {
  const contents = await fetchGithubContents(owner, repo, subPath)
  let count = 0

  for (const item of contents) {
    const localPath = path.join(targetDir, item.name)
    if (item.type === "dir") {
      fs.mkdirSync(localPath, { recursive: true })
      count += await downloadContentsRecursive(owner, repo, localPath, item.path, counter)
    } else if (item.type === "file" && item.download_url) {
      counter.current++
      showProgress(counter.current, item.name)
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

// ── SkillsHub zip package download ─────────────────────────────────

async function downloadZipPackage(url: string, targetDir: string): Promise<number> {
  const res = await fetch(url, {
    headers: { "User-Agent": "skillshub-cli" },
    redirect: "follow",
  })
  if (!res.ok) {
    throw new Error(`Package download failed: HTTP ${res.status}`)
  }

  const tmpDir = fs.mkdtempSync(path.join(targetDir, "__tmp_zip_"))
  const tmpFile = path.join(tmpDir, "skill.zip")
  const extractDir = path.join(tmpDir, "extract")
  fs.mkdirSync(extractDir, { recursive: true })
  fs.writeFileSync(tmpFile, Buffer.from(await res.arrayBuffer()))

  try {
    execFileSync("unzip", ["-q", tmpFile, "-d", extractDir], { stdio: "ignore" })
  } catch {
    fs.rmSync(tmpDir, { recursive: true, force: true })
    throw new Error("zip extraction failed; make sure the unzip command is available")
  }

  let srcDir = extractDir
  const rootEntries = fs.readdirSync(extractDir, { withFileTypes: true })
  const rootSkillMd = path.join(extractDir, "SKILL.md")
  const rootDirs = rootEntries.filter((entry) => entry.isDirectory())
  if (!fs.existsSync(rootSkillMd) && rootDirs.length === 1) {
    srcDir = path.join(extractDir, rootDirs[0].name)
  }

  const count = copyDir(srcDir, targetDir)
  fs.rmSync(tmpDir, { recursive: true, force: true })
  return count
}

async function installSkillPayload(info: SkillInfo, targetDir: string): Promise<number> {
  if (info.downloadUrl) {
    console.log(`> Downloading ${info.slug}@${info.version} from SkillsHub package storage...`)
    return downloadZipPackage(info.downloadUrl, targetDir)
  }

  if (info.githubUrl) {
    const parsed = parseGithubUrl(info.githubUrl)
    if (parsed) {
      console.log(`> Downloading ${info.slug}@${info.version} from GitHub...`)
      return downloadSkillFiles(parsed, targetDir)
    }
  }

  // Fallback: 如果 API 返回了 content（SKILL.md 内容），直接写入
  if (info.content) {
    console.log(`> Writing ${info.slug}@${info.version} SKILL.md from API content...`)
    fs.writeFileSync(path.join(targetDir, "SKILL.md"), info.content)
    return 1
  }

  throw new Error("No package URL, GitHub URL, or content available for this skill")
}

// ── Install command ─────────────────────────────────────────────────

export async function install(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error(`Usage: sklhub add <author/skill-name> [--agent <agent>]

Supported agents: ${listAgentKeys().join(", ")}

Examples:
  sklhub add pskoett/self-improving-agent --agent claude
  sklhub add steipete/github --agent kiro`)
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

  console.log(`> Resolving ${owner}/${slug} from SkillsHub install API...`)
  let info: SkillInfo | null = null
  try {
    info = await fetchSkillInfo(`${owner}/${slug}`)
    if (info.downloadUrl) {
      console.log(`> Resolved package via API (${info.storageProvider || "storage"})`)
    } else if (info.githubUrl) {
      console.log(`> Resolved GitHub URL via API`)
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes("404") || msg.includes("未找到")) {
      console.warn(`> Skill "${owner}/${slug}" not found in SkillsHub registry`)
      console.log(`> Trying direct GitHub download...`)
    } else {
      console.log(`> SkillsHub API unavailable (${msg}), trying GitHub fallback...`)
    }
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

    let fileCount: number
    if (info) {
      fileCount = await installSkillPayload(info, skillDir)
    } else {
      const target = await resolveRepoTarget(owner, slug)
      fileCount = await downloadSkillFiles(target, skillDir)
    }
    console.log(`> Download complete, ${fileCount} files`)

    // 验证安装完整性
    if (fileCount === 0) {
      fs.rmSync(skillDir, { recursive: true, force: true })
      console.error("Error: No files were downloaded. The skill may not exist or the repository is empty.")
      process.exit(1)
    }
    if (!findSkillMd(skillDir)) {
      console.warn("⚠ Warning: SKILL.md not found in installed files. The skill may be incomplete.")
    }

    const config = loadConfig()
    config.skills[`${owner}/${slug}`] = {
      name: slug,
      version: info?.version || "latest",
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

    try {
      let fileCount: number
      if (info) {
        fileCount = await installSkillPayload(info, skillDir)
      } else {
        const target = await resolveRepoTarget(owner, slug)
        fileCount = await downloadSkillFiles(target, skillDir)
      }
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
    version: info?.version || "latest",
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
