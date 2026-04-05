import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"

const VALID_DIMENSIONS = ["featured", "hot", "downloads", "newest"] as const
type Dimension = (typeof VALID_DIMENSIONS)[number]

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const dimension = (searchParams.get("dimension") || "featured") as string
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10))
  const pageSize = Math.min(50, Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10)))

  if (!VALID_DIMENSIONS.includes(dimension as Dimension)) {
    return NextResponse.json(
      { error: "无效的 dimension，可选: featured, hot, downloads, newest" },
      { status: 400 }
    )
  }

  try {
    const dim = dimension as Dimension
    const skip = (page - 1) * pageSize

    const where: Record<string, unknown> = { isPublished: true }
    if (dim === "featured") where.isFeatured = true
    if (dim === "hot") where.isHot = true

    const orderBy =
      dim === "newest"
        ? { createdAt: "desc" as const }
        : { downloads: "desc" as const }

    const [skills, total] = await Promise.all([
      prisma.scrapedSkill.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          descriptionZh: true,
          author: true,
          version: true,
          downloads: true,
          stars: true,
          githubStars: true,
          githubUrl: true,
          createdAt: true,
          category: { select: { name: true } },
        },
      }),
      prisma.scrapedSkill.count({ where }),
    ])

    const items = skills.map((s, i) => ({
      rank: skip + i + 1,
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.descriptionZh || s.description,
      author: s.author?.replace(/^@/, "") || "unknown",
      version: s.version,
      downloads: s.downloads,
      stars: s.stars,
      githubStars: s.githubStars,
      githubUrl: s.githubUrl,
      createdAt: s.createdAt,
      categoryName: s.category?.name || null,
    }))

    return NextResponse.json({
      dimension: dim,
      items,
      page,
      pageSize,
      total,
      hasMore: skip + pageSize < total,
    })
  } catch (err) {
    return NextResponse.json(
      { error: "榜单服务暂时不可用" },
      { status: 500 }
    )
  }
}
