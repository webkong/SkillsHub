import { getCategoryTree, getAllSkills } from "@/lib/actions/category"
import { CategoriesClient } from "./categories-client"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "分类浏览 - SkillsHub",
  description: "按场景、职业或技术分类浏览 AI Agent Skills",
}

interface Props {
  searchParams: Promise<{ sort?: string; page?: string }>
}

export default async function CategoriesPage({ searchParams }: Props) {
  const { sort = "downloads", page = "1" } = await searchParams

  const sortBy = (["downloads", "ratingAvg", "createdAt"] as const).includes(
    sort as "downloads" | "ratingAvg" | "createdAt"
  )
    ? (sort as "downloads" | "ratingAvg" | "createdAt")
    : "downloads"

  const [categories, { skills, total }] = await Promise.all([
    getCategoryTree(),
    getAllSkills(Number(page), 20, sortBy),
  ])

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 分类浏览 ─────────────────────────────────"}
      </h1>
      <CategoriesClient
        categories={categories}
        skills={skills}
        total={total}
        currentSort={sortBy}
        currentPage={Number(page)}
      />
    </div>
  )
}
