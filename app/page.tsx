import { prisma } from "@/lib/db"
import { HomeClient } from "@/components/home-client"

export const dynamic = "force-dynamic"

async function getHomeData() {
  try {
    const [categories, skills, stacks] = await Promise.all([
      prisma.category.findMany({
        where: { parentId: null },
        include: { _count: { select: { skills: true } } },
        take: 8,
        orderBy: { skills: { _count: "desc" } },
      }),
      prisma.skill.findMany({
        where: { isPublished: true },
        include: { author: { select: { name: true } } },
        orderBy: { downloads: "desc" },
        take: 6,
      }),
      prisma.skillStack.findMany({
        include: { _count: { select: { items: true } } },
        orderBy: { updatedAt: "desc" },
        take: 8,
      }),
    ])
    return { categories, skills, stacks }
  } catch {
    return { categories: [], skills: [], stacks: [] }
  }
}

export default async function Home() {
  const { categories, skills, stacks } = await getHomeData()

  return <HomeClient categories={categories} skills={skills} stacks={stacks} />
}
