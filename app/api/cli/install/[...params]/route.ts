import { prisma } from "@/lib/db"
import { redis } from "@/lib/redis"
import { CACHE_TTL } from "@/lib/constants"
import { NextRequest, NextResponse } from "next/server"

const RATE_LIMIT_MAX = 30 // 每 IP 每分钟最多 30 次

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

  // 支持: /api/cli/install/author/slug[/version] 或 /api/cli/install/slug[/version]
  let skillName: string
  let version: string | undefined

  if (segments.length >= 3) {
    // author/slug/version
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
      skillName = segments[1]
    }
  } else {
    skillName = segments[0]
  }

  if (!skillName) {
    return NextResponse.json({ error: "缺少 skill 名称" }, { status: 400 })
  }

  // 1. 先查用户发布的 Skill
  const skill = await prisma.skill.findUnique({
    where: { slug: skillName },
    include: {
      versions: {
        where: version ? { version } : { isActive: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  })

  if (skill && skill.isPublished && skill.versions[0]) {
    const activeVersion = skill.versions[0]
    await prisma.skill.update({
      where: { id: skill.id },
      data: { downloads: { increment: 1 } },
    })
    return NextResponse.json({
      id: skill.id,
      name: skill.name,
      slug: skill.slug,
      version: activeVersion.version,
      content: activeVersion.content,
      packageUrl: activeVersion.packageUrl,
    })
  }

  // 2. 再查爬取的 ScrapedSkill
  const scraped = await prisma.scrapedSkill.findUnique({
    where: { slug: skillName },
  })

  if (!scraped || !scraped.isPublished) {
    return NextResponse.json({ error: `Skill "${skillName}" 未找到` }, { status: 404 })
  }

  await prisma.scrapedSkill.update({
    where: { id: scraped.id },
    data: { downloads: { increment: 1 } },
  })

  return NextResponse.json({
    id: scraped.id,
    name: scraped.name,
    slug: scraped.slug,
    version: scraped.version || "latest",
    author: scraped.author,
    githubUrl: scraped.githubUrl,
  })
}
