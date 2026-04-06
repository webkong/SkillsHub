import { prisma } from "@/lib/db"
import { HomeClient } from "@/components/home-client"

export const dynamic = "force-dynamic"

const CATEGORY_SLUGS = [
  "development", "data-ai", "content-media", "testing-security",
  "tools", "business", "research", "documentation", "databases", "devops",
]

export default async function Home() {
  let categories: any[] = []
  let featuredSkills: any[] = []
  let hotSkills: any[] = []

  try {
    const [cats, featured, hot] = await Promise.all([
      prisma.category.findMany({
        where: { slug: { in: CATEGORY_SLUGS } },
        select: {
          id: true, name: true, slug: true, icon: true,
          _count: { select: { scrapedSkills: true } },
        },
        orderBy: { scrapedSkills: { _count: "desc" } },
      }),
      prisma.scrapedSkill.findMany({
        where: { isFeatured: true, isPublished: true },
        orderBy: { downloads: "desc" },
        take: 6,
        select: {
          id: true, name: true, slug: true, description: true,
          descriptionZh: true, author: true, version: true,
          downloads: true, stars: true, ratingAvg: true,
          githubStars: true, githubUrl: true,
          category: { select: { name: true, slug: true } },
        },
      }),
      prisma.scrapedSkill.findMany({
        where: { isHot: true, isPublished: true },
        orderBy: { downloads: "desc" },
        take: 12,
        select: {
          id: true, name: true, slug: true, description: true,
          descriptionZh: true, author: true, version: true,
          downloads: true, stars: true, ratingAvg: true,
          githubStars: true, githubUrl: true,
          category: { select: { name: true, slug: true } },
        },
      }),
    ])

    categories = cats.map((c) => ({
      id: c.id, name: c.name, slug: c.slug, icon: c.icon,
      _count: { skills: c._count.scrapedSkills },
    }))
    featuredSkills = featured
    hotSkills = hot
  } catch (err) {
    console.error("[home] Error:", err)
  }

  return (
    <HomeClient
      categories={categories}
      featuredSkills={featuredSkills}
      hotSkills={hotSkills}
      stacks={[]}
    />
  )
}
