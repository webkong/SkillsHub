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
  const [skillName, version] = segments

  if (!skillName) {
    return NextResponse.json({ error: "缺少 skill 名称" }, { status: 400 })
  }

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

  if (!skill || !skill.isPublished) {
    return NextResponse.json({ error: `Skill "${skillName}" 未找到` }, { status: 404 })
  }

  const activeVersion = skill.versions[0]
  if (!activeVersion) {
    return NextResponse.json({ error: "无可用版本" }, { status: 404 })
  }

  // 增加下载量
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
