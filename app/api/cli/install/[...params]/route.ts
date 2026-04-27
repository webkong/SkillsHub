import { prisma } from "@/lib/db"
import { redis } from "@/lib/redis"
import { CACHE_TTL } from "@/lib/constants"
import { resolveSkillPackageDownloadUrl } from "@/lib/skill-package-storage"
import { NextRequest, NextResponse } from "next/server"

const RATE_LIMIT_MAX = 30 // 每 IP 每分钟最多 30 次

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const AGENT_DIRS: Record<string, string> = {
  claude: "$HOME/.claude/skills",
  codex: "$HOME/.codex/skills",
  gemini: "$HOME/.gemini/skills",
  opencode: "$HOME/.opencode/skills",
  openclaw: "$HOME/.openclaw/skills",
  copilot: "$HOME/.copilot/skills",
  cursor: "$HOME/.cursor/skills",
  windsurf: "$HOME/.codeium/windsurf/skills",
  cline: "$HOME/.cline/skills",
  roo: "$HOME/.roo/skills",
  kiro: "$HOME/.kiro/skills",
  junie: "$HOME/.junie/skills",
  augment: "$HOME/.augment/skills",
  warp: "$HOME/.warp/skills",
  goose: "$HOME/.config/goose/skills",
}

const MAX_GITHUB_INSTALL_FILES = 200
const MAX_GITHUB_INSTALL_BYTES = 20 * 1024 * 1024

interface GitHubInstallFile {
  path: string
  url: string
  size: number
}

interface GitHubContentItem {
  path: string
  name: string
  type: "file" | "dir" | string
  size?: number
  download_url?: string | null
}

function parseGitHubTreeUrl(url: string): { owner: string; repo: string; branch: string; subPath: string } | null {
  const parsed = url.match(/github\.com\/([^/]+)\/([^/#?]+)/)
  if (!parsed) return null

  const owner = parsed[1]
  const repo = parsed[2].replace(/\.git$/, "")
  const tree = url.match(/\/tree\/([^/]+)\/(.+?)(?:[?#].*)?$/)
  return {
    owner,
    repo,
    branch: tree?.[1] || "main",
    subPath: (tree?.[2] || "").replace(/^\/+|\/+$/g, ""),
  }
}

function encodeGitHubContentsPath(path: string): string {
  return path.split("/").filter(Boolean).map(encodeURIComponent).join("/")
}

async function fetchGitHubContentFiles(params: {
  owner: string
  repo: string
  branch: string
  subPath: string
  currentPath: string
  rootPath: string
  headers: Record<string, string>
  files: GitHubInstallFile[]
}): Promise<string | null> {
  const encodedPath = encodeGitHubContentsPath(params.currentPath)
  const url = `https://api.github.com/repos/${params.owner}/${params.repo}/contents/${encodedPath}?ref=${encodeURIComponent(params.branch)}`
  const res = await fetch(url, { headers: params.headers })
  if (!res.ok) return `GitHub 子目录读取失败: ${res.status}`

  const data = await res.json() as GitHubContentItem | GitHubContentItem[]
  const items = Array.isArray(data) ? data : [data]

  for (const item of items) {
    if (item.type === "dir") {
      const error = await fetchGitHubContentFiles({
        ...params,
        currentPath: item.path,
      })
      if (error) return error
      continue
    }
    if (item.type !== "file") continue

    const relPath = item.path.startsWith(`${params.rootPath}/`)
      ? item.path.slice(params.rootPath.length + 1)
      : item.name
    if (!relPath || relPath.includes("..")) continue

    params.files.push({
      path: relPath,
      size: item.size || 0,
      url: item.download_url || `https://raw.githubusercontent.com/${params.owner}/${params.repo}/${encodeURIComponent(params.branch)}/${encodeGitHubContentsPath(item.path)}`,
    })

    if (params.files.length > MAX_GITHUB_INSTALL_FILES) {
      return `GitHub 子目录文件过多（>${MAX_GITHUB_INSTALL_FILES}），已阻止安装`
    }
    const totalSize = params.files.reduce((sum, file) => sum + file.size, 0)
    if (totalSize > MAX_GITHUB_INSTALL_BYTES) {
      return `GitHub 子目录过大（>${Math.ceil(MAX_GITHUB_INSTALL_BYTES / 1024 / 1024)}MB），已阻止安装`
    }
  }

  return null
}

async function resolveGitHubInstallFiles(githubUrl: string): Promise<{ files?: GitHubInstallFile[]; error?: string }> {
  const parsed = parseGitHubTreeUrl(githubUrl)
  if (!parsed) return { error: "无法解析 GitHub 地址" }

  if (!parsed.subPath) {
    return { error: "该 GitHub 地址未指向具体 Skill 子目录，已阻止整仓库安装" }
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "SkillsHub",
  }
  const token = process.env.GITHUB_TOKENS?.split(",")[0]?.trim() || process.env.GITHUB_TOKEN
  if (token) headers.Authorization = `Bearer ${token}`

  const files: GitHubInstallFile[] = []
  const error = await fetchGitHubContentFiles({
    ...parsed,
    currentPath: parsed.subPath,
    rootPath: parsed.subPath,
    headers,
    files,
  })
  if (error) return { error }

  if (files.length === 0) return { error: "GitHub 子目录中没有可安装文件" }
  if (!files.some((file) => file.path.toLowerCase() === "skill.md")) {
    return { error: "GitHub 子目录中未找到 SKILL.md" }
  }
  if (files.length > MAX_GITHUB_INSTALL_FILES) {
    return { error: `GitHub 子目录文件过多（${files.length}），已阻止安装` }
  }
  const totalSize = files.reduce((sum, file) => sum + file.size, 0)
  if (totalSize > MAX_GITHUB_INSTALL_BYTES) {
    return { error: `GitHub 子目录过大（${Math.ceil(totalSize / 1024 / 1024)}MB），已阻止安装` }
  }

  return { files }
}

function parseAgentKeys(req: NextRequest): string[] {
  const value = req.nextUrl.searchParams.get("agent") || req.nextUrl.searchParams.get("agents") || ""
  return value
    .split(",")
    .map((key) => key.trim())
    .filter(Boolean)
}

function wantsShellInstaller(req: NextRequest): boolean {
  const format = req.nextUrl.searchParams.get("format") || req.nextUrl.searchParams.get("type")
  return format === "sh" || format === "shell"
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\"'\"'`)}'`
}

function agentCaseScript(): string {
  return Object.entries(AGENT_DIRS)
    .map(([key, dir]) => `    ${key}) printf '%s\\n' "${dir}" ;;`)
    .join("\n")
}

function shellInstallerScript(params: {
  name: string
  slug: string
  version: string
  downloadUrl?: string | null
  githubUrl?: string | null
  githubFiles?: GitHubInstallFile[]
  selectedAgents: string[]
}): string {
  const selectedAgents = params.selectedAgents.join(" ")
  const githubFilesScript = (params.githubFiles || [])
    .map((file) => `${file.path}\t${file.url}`)
    .join("\n")

  return `#!/bin/sh
set -eu

SKILL_NAME=${shellQuote(params.name)}
SKILL_SLUG=${shellQuote(params.slug)}
SKILL_VERSION=${shellQuote(params.version)}
PACKAGE_URL=${shellQuote(params.downloadUrl || "")}
GITHUB_URL=${shellQuote(params.githubUrl || "")}
SELECTED_AGENTS=${shellQuote(selectedAgents)}
GITHUB_FILES=${shellQuote(githubFilesScript)}

agent_dir() {
  case "$1" in
${agentCaseScript()}
    *) return 1 ;;
  esac
}

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

copy_skill() {
  base_dir="$1"
  target_dir="$base_dir/$SKILL_SLUG"
  mkdir -p "$base_dir"
  rm -rf "$target_dir"
  mkdir -p "$target_dir"
  cp -R "$SRC_DIR"/. "$target_dir"/
  echo "Installed $SKILL_NAME@$SKILL_VERSION -> $target_dir"
}

download_zip_package() {
  require_cmd curl
  if ! command -v unzip >/dev/null 2>&1; then
    echo "Missing required command: unzip" >&2
    exit 1
  fi

  curl -fL "$PACKAGE_URL" -o "$TMP_DIR/skill.zip"
  mkdir -p "$TMP_DIR/extract"
  unzip -q "$TMP_DIR/skill.zip" -d "$TMP_DIR/extract"

  SRC_DIR="$TMP_DIR/extract"
  if [ ! -f "$SRC_DIR/SKILL.md" ]; then
    only_dir="$(find "$SRC_DIR" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
    if [ -n "$only_dir" ] && [ -f "$only_dir/SKILL.md" ]; then
      SRC_DIR="$only_dir"
    fi
  fi
}

download_github_package() {
  require_cmd curl
  if [ -z "$GITHUB_FILES" ]; then
    echo "No GitHub file list is available for $SKILL_NAME. Refusing to download the full repository." >&2
    exit 1
  fi

  SRC_DIR="$TMP_DIR/github"
  mkdir -p "$SRC_DIR"
  printf '%s\\n' "$GITHUB_FILES" | while IFS='	' read -r rel_path raw_url; do
    [ -n "$rel_path" ] || continue
    target="$SRC_DIR/$rel_path"
    mkdir -p "$(dirname "$target")"
    curl -fsSL "$raw_url" -o "$target"
  done
}

TMP_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

if [ -n "$PACKAGE_URL" ]; then
  download_zip_package
elif [ -n "$GITHUB_URL" ]; then
  download_github_package
else
  echo "No package URL or GitHub URL is available for $SKILL_NAME" >&2
  exit 1
fi

if [ ! -d "$SRC_DIR" ]; then
  echo "Skill source directory not found" >&2
  exit 1
fi

if [ -n "$SELECTED_AGENTS" ]; then
  for agent in $SELECTED_AGENTS; do
    base_dir="$(agent_dir "$agent" || true)"
    if [ -z "$base_dir" ]; then
      echo "Unsupported agent: $agent" >&2
      exit 1
    fi
    copy_skill "$base_dir"
  done
else
  copy_skill "$HOME/.skillshub/skills"
fi
`
}

async function checkRateLimit(ip: string): Promise<boolean> {
  const key = `ratelimit:cli:install:${ip}`
  try {
    const count = await redis.incr(key)
    if (count === 1) await redis.expire(key, CACHE_TTL.RATE_LIMIT)
    return count <= RATE_LIMIT_MAX
  } catch {
    return true // Redis 不可用时放行
  }
}

// GET /api/cli/install/:skillName/:version?
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ params: string[] }> }
) {
  const ip = _request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  const allowed = await checkRateLimit(ip)
  if (!allowed) {
    return NextResponse.json({ error: "请求过于频繁，请稍后重试" }, { status: 429 })
  }

  const { params: segments } = await params
  const selectedAgents = parseAgentKeys(_request)

  // 支持: /api/cli/install/author/slug[/version] 或 /api/cli/install/slug[/version]
  let skillName: string
  let version: string | undefined
  let namespace: string | undefined

  if (segments.length >= 3) {
    // author/slug/version
    namespace = segments[0].replace(/^@/, "").toLowerCase()
    skillName = segments[1]
    version = segments[2]
  } else if (segments.length === 2) {
    // 可能是 author/slug 或 slug/version
    // 如果第二个 segment 像版本号（含数字或 "latest"），当作 slug/version
    const isVersion = /^\d|^latest$/i.test(segments[1])
    if (isVersion) {
      skillName = segments[0]
      version = segments[1]
    } else {
      // author/slug
      namespace = segments[0].replace(/^@/, "").toLowerCase()
      skillName = segments[1]
    }
  } else {
    skillName = segments[0]
  }

  if (!skillName) {
    return NextResponse.json({ error: "缺少 skill 名称" }, { status: 400 })
  }

  // 1. 先查用户发布的 Skill
  const skill = namespace
    ? await prisma.skill.findUnique({
        where: { namespace_slug: { namespace, slug: skillName } },
        include: {
          versions: {
            where: version ? { version } : { isActive: true },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      })
    : await prisma.skill.findFirst({
        where: { slug: skillName, visibility: "PUBLIC", isPublished: true },
        include: {
          versions: {
            where: version ? { version } : { isActive: true },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      })

  if (skill && skill.isPublished && skill.visibility === "PUBLIC" && skill.versions[0]) {
    const activeVersion = skill.versions[0]
    await prisma.skill.update({
      where: { id: skill.id },
      data: { downloads: { increment: 1 } },
    })
    const packageInfo = activeVersion.packageUrl
      ? await resolveSkillPackageDownloadUrl(activeVersion.packageUrl, _request.url)
      : null
    if (wantsShellInstaller(_request)) {
      if (!packageInfo?.downloadUrl) {
        return NextResponse.json({ error: "该 Skill 暂无可安装的 zip 包" }, { status: 404 })
      }
      return new NextResponse(
        shellInstallerScript({
          name: skill.name,
          slug: skill.slug,
          version: activeVersion.version,
          downloadUrl: packageInfo.downloadUrl,
          selectedAgents,
        }),
        {
          headers: {
            "Content-Type": "text/x-shellscript; charset=utf-8",
            "Cache-Control": "no-store",
          },
        }
      )
    }
    return NextResponse.json({
      id: skill.id,
      name: skill.name,
      slug: skill.slug,
      version: activeVersion.version,
      content: activeVersion.content,
      packageUrl: activeVersion.packageUrl,
      downloadUrl: packageInfo?.downloadUrl,
      storageProvider: packageInfo?.provider,
      selectedAgents,
      install: packageInfo?.downloadUrl
        ? {
            curl: `curl -L '${packageInfo.downloadUrl}' -o '${skill.slug}-${activeVersion.version}.zip'`,
            agents: selectedAgents,
          }
        : undefined,
    })
  }

  // 2. 再查爬取的 ScrapedSkill（先按 slug 精确匹配，再按 author+slug 模糊匹配）
  let scraped = await prisma.scrapedSkill.findUnique({
    where: { slug: skillName },
  })

  // slug 未命中时，尝试用 author 辅助查找
  if (!scraped && segments.length >= 2) {
    const author = segments[0]
    scraped = await prisma.scrapedSkill.findFirst({
      where: {
        slug: skillName,
        author: { contains: author, mode: "insensitive" },
      },
    })
    // 还查不到，尝试 author-slug 组合作为 slug
    if (!scraped) {
      scraped = await prisma.scrapedSkill.findUnique({
        where: { slug: `${author}-${skillName}` },
      })
    }
  }

  if (!scraped || !scraped.isPublished) {
    return NextResponse.json({ error: `Skill "${skillName}" 未找到` }, { status: 404 })
  }

  await prisma.scrapedSkill.update({
    where: { id: scraped.id },
    data: { downloads: { increment: 1 } },
  })

  if (wantsShellInstaller(_request)) {
    if (!scraped.githubUrl) {
      return NextResponse.json({ error: "该 Skill 暂无可安装的 GitHub 地址" }, { status: 404 })
    }
    const githubInstall = await resolveGitHubInstallFiles(scraped.githubUrl)
    if (githubInstall.error || !githubInstall.files) {
      return NextResponse.json({ error: githubInstall.error || "GitHub 安装文件解析失败" }, { status: 400 })
    }
    return new NextResponse(
      shellInstallerScript({
        name: scraped.name,
        slug: scraped.slug,
        version: scraped.version || "latest",
        githubUrl: scraped.githubUrl,
        githubFiles: githubInstall.files,
        selectedAgents,
      }),
      {
        headers: {
          "Content-Type": "text/x-shellscript; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    )
  }

  return NextResponse.json({
    id: scraped.id,
    name: scraped.name,
    slug: scraped.slug,
    version: scraped.version || "latest",
    author: scraped.author,
    githubUrl: scraped.githubUrl,
    selectedAgents,
  })
}
