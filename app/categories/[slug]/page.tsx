import { getCategoryTree, getCategorySkills } from "@/lib/actions/category"
import { CategorySlugClient } from "./category-slug-client"
import { notFound } from "next/navigation"

export const dynamic = "force-dynamic"

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ sort?: string; page?: string }>
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return { title: `${slug} - 分类浏览 - SkillsHub` }
}

export default async function CategorySlugPage({ params, searchParams }: Props) {
  const { slug } = await params
  const { sort = "downloads", page = "1" } = await searchParams

  const sortBy = (["downloads", "ratingAvg", "createdAt"] as const).includes(
    sort as "downloads" | "ratingAvg" | "createdAt"
  )
    ? (sort as "downloads" | "ratingAvg" | "createdAt")
    : "downloads"

  const [categories, { skills, total }] = await Promise.all([
    getCategoryTree(),
    getCategorySkills(slug, Number(page), 20, sortBy),
  ])

  // 验证 slug 是否存在于分类树中
  const allSlugs = categories.flatMap((c) => [c.slug, ...c.children.map((ch) => ch.slug)])
  if (!allSlugs.includes(slug)) notFound()

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 分类浏览 / " + slug + " ─────────────────────"}
      </h1>
      <CategorySlugClient
        categories={categories}
        skills={skills}
        total={total}
        currentSlug={slug}
        currentSort={sortBy}
        currentPage={Number(page)}
      />
    </div>
  )
}
