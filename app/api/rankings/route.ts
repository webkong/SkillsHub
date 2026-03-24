import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { redis } from "@/lib/redis"
import { CACHE_TTL } from "@/lib/constants"

const VALID_DIMENSIONS = ["downloads", "rating", "newest"] as const
type Dimension = (typeof VALID_DIMENSIONS)[number]

function getCacheKey(dimension: Dimension, limit: number) {
  return `rankings:${dimension}:${limit}`
}

function getOrderBy(dimension: Dimension) {
  switch (dimension) {
    case "downloads":
      return { downloads: "desc" as const }
    case "rating":
      return { ratingAvg: "desc" as const }
    case "newest":
      return { createdAt: "desc" as const }
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const dimension = searchParams.get("dimension") || "downloads"
  const parsedLimit = parseInt(searchParams.get("limit") || "50", 10)
  const limit = Math.min(50, Math.max(1, Number.isNaN(parsedLimit) ? 50 : parsedLimit))

  if (!VALID_DIMENSIONS.includes(dimension as Dimension)) {
    return NextResponse.json(
      { error: "无效的 dimension 参数，可选值: downloads, rating, newest" },
      { status: 400 }
    )
  }

  const dim = dimension as Dimension
  const cacheKey = getCacheKey(dim, limit)

  try {
    // 尝试读取缓存
    const cached = await redis.get(cacheKey).catch(() => null)
    if (cached) {
      return NextResponse.json(JSON.parse(cached))
    }

    const skills = await prisma.skill.findMany({
      where: { isPublished: true },
      orderBy: getOrderBy(dim),
      take: limit,
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        downloads: true,
        ratingAvg: true,
        ratingCount: true,
        createdAt: true,
        author: { select: { name: true, email: true } },
      },
    })

    const items = skills.map((s, i) => ({
      rank: i + 1,
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      downloads: s.downloads,
      ratingAvg: s.ratingAvg,
      ratingCount: s.ratingCount,
      createdAt: s.createdAt,
      author: s.author.name || s.author.email || "unknown",
    }))

    const result = { dimension: dim, items }

    // 写入缓存
    await redis.set(cacheKey, JSON.stringify(result), "EX", CACHE_TTL.RANKINGS).catch(() => {})

    return NextResponse.json(result)
  } catch {
    return NextResponse.json(
      { error: "榜单服务暂时不可用，请稍后重试" },
      { status: 500 }
    )
  }
}
