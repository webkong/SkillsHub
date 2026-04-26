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
  selectedAgents: string[]
}): string {
  const selectedAgents = params.selectedAgents.join(" ")

  return `#!/bin/sh
set -eu

SKILL_NAME=${shellQuote(params.name)}
SKILL_SLUG=${shellQuote(params.slug)}
SKILL_VERSION=${shellQuote(params.version)}
PACKAGE_URL=${shellQuote(params.downloadUrl || "")}
GITHUB_URL=${shellQuote(params.githubUrl || "")}
SELECTED_AGENTS=${shellQuote(selectedAgents)}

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
  require_cmd tar

  repo="$(printf '%s' "$GITHUB_URL" | sed -E 's#.*github.com/([^/]+/[^/#?]+).*#\\1#')"
  repo="\${repo%.git}"
  subpath="$(printf '%s' "$GITHUB_URL" | sed -nE 's#.*github.com/[^/]+/[^/]+/tree/[^/]+/(.*)#\\1#p')"

  if [ -z "$repo" ] || [ "$repo" = "$GITHUB_URL" ]; then
    echo "Cannot parse GitHub URL: $GITHUB_URL" >&2
    exit 1
  fi

  archive="$TMP_DIR/archive.tar.gz"
  if ! curl -fL "https://github.com/$repo/archive/refs/heads/main.tar.gz" -o "$archive"; then
    curl -fL "https://github.com/$repo/archive/refs/heads/master.tar.gz" -o "$archive"
  fi
  tar -xzf "$archive" -C "$TMP_DIR"

  root_dir="$(find "$TMP_DIR" -mindepth 1 -maxdepth 1 -type d ! -name extract | head -n 1)"
  SRC_DIR="$root_dir"
  if [ -n "$subpath" ]; then
    SRC_DIR="$root_dir/$subpath"
  fi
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
    return new NextResponse(
      shellInstallerScript({
        name: scraped.name,
        slug: scraped.slug,
        version: scraped.version || "latest",
        githubUrl: scraped.githubUrl,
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
