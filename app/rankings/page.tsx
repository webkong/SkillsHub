import { prisma } from "@/lib/db"
import { redis } from "@/lib/redis"
import { RankingsClient } from "./rankings-client"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "排行榜 - SkillsHub",
  description: "查看下载量、评分、最新发布的 AI Agent Skills 排行榜",
}

const CACHE_TTL = 3600
const LIMIT = 50

async function getRankingData(dimension: "downloads" | "rating" | "newest") {
  const cacheKey = `rankings:${dimension}:${LIMIT}`
  const cached = await redis.get(cacheKey).catch(() => null)
  if (cached) return JSON.parse(cached)

  const orderBy =
    dimension === "downloads"
      ? { downloads: "desc" as const }
      : dimension === "rating"
        ? { ratingAvg: "desc" as const }
        : { createdAt: "desc" as const }

  const skills = await prisma.skill.findMany({
    where: { isPublished: true },
    orderBy,
    take: LIMIT,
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
    createdAt: s.createdAt.toISOString(),
    author: s.author.name || s.author.email || "unknown",
  }))

  const result = { dimension, items }
  await redis.set(cacheKey, JSON.stringify(result), "EX", CACHE_TTL).catch(() => {})
  return result
}

export default async function RankingsPage() {
  const [downloads, rating, newest] = await Promise.all([
    getRankingData("downloads"),
    getRankingData("rating"),
    getRankingData("newest"),
  ])

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 排行榜 ─────────────────────────────────"}
      </h1>
      <RankingsClient
        data={{ downloads: downloads.items, rating: rating.items, newest: newest.items }}
      />
    </div>
  )
}
