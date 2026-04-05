"use client"

import { useRouter } from "next/navigation"
import { CategoryTree } from "@/components/category-tree"
import { useI18n } from "@/lib/i18n/context"
import { getCategoryName } from "@/lib/i18n/category-name"

interface CategoryData {
  id: string
  name: string
  slug: string
  icon: string | null
  skillCount: number
  children: {
    id: string
    name: string
    slug: string
    icon: string | null
    skillCount: number
  }[]
}

export function CategoriesClient({ categories }: { categories: CategoryData[] }) {
  const router = useRouter()
  const { t } = useI18n()

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-8">
      {/* 目录树 */}
      <div className="rounded border border-border bg-card p-4">
        <CategoryTree
          categories={categories}
          onSelect={(slug) => router.push(`/categories/${slug}`)}
        />
      </div>

      {/* 分类卡片网格 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {categories.map((cat) => (
          <a
            key={cat.id}
            href={`/categories/${cat.slug}`}
            className="group flex flex-col items-center gap-2 p-5 rounded border border-border bg-card hover:border-primary/50 hover:shadow-[0_0_15px_rgba(34,197,94,0.1)] transition-all"
          >
            <span className="text-3xl">{cat.icon || "📁"}</span>
            <span className="text-sm font-medium text-foreground">{getCategoryName(t, cat.slug, cat.name)}</span>
            <span className="text-xs text-muted-foreground font-mono">{cat.skillCount} skills</span>
          </a>
        ))}
      </div>
    </div>
  )
}
