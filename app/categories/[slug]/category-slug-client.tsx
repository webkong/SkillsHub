"use client"

import { useRouter } from "next/navigation"
import { CategoryTree } from "@/components/category-tree"
import { SkillCard } from "@/components/skill-card"
import { cn } from "@/lib/utils"
import type { AgentType } from "@prisma/client"

interface CategoryData {
  id: string
  name: string
  slug: string
  icon: string | null
  skillCount: number
  children: { id: string; name: string; slug: string; icon: string | null; skillCount: number }[]
}

interface SkillData {
  id: string
  name: string
  slug: string
  description: string
  downloads: number
  ratingAvg: number
  ratingCount: number
  supportedAgents: AgentType[]
  author: { name: string | null }
  category: { name: string; slug: string }
  createdAt: Date
}

const sortOptions = [
  { value: "downloads", label: "下载量" },
  { value: "ratingAvg", label: "评分" },
  { value: "createdAt", label: "最新" },
] as const

interface Props {
  categories: CategoryData[]
  skills: SkillData[]
  total: number
  currentSlug: string
  currentSort: string
  currentPage: number
}

export function CategorySlugClient({ categories, skills, total, currentSlug, currentSort, currentPage }: Props) {
  const router = useRouter()
  const totalPages = Math.ceil(total / 20)

  const navigate = (slug: string, sort?: string, page?: number) => {
    const s = sort || currentSort
    const p = page || 1
    router.push(`/categories/${slug}?sort=${s}&page=${p}`)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8">
      {/* 侧边分类树 */}
      <div className="rounded border border-border bg-card p-4 h-fit lg:sticky lg:top-20">
        <CategoryTree
          categories={categories}
          selectedSlug={currentSlug}
          onSelect={(slug) => navigate(slug)}
        />
      </div>

      {/* 右侧内容 */}
      <div>
        {/* 排序栏 */}
        <div className="flex items-center gap-2 mb-6 font-mono text-xs">
          <span className="text-muted-foreground">排序:</span>
          {sortOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => navigate(currentSlug, opt.value)}
              className={cn(
                "rounded border px-3 py-1 transition-colors",
                currentSort === opt.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:border-primary/50"
              )}
            >
              {opt.label}
            </button>
          ))}
          <span className="ml-auto text-muted-foreground">共 {total} 个 Skills</span>
        </div>

        {/* Skill 网格 */}
        {skills.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {skills.map((skill) => (
              <SkillCard
                key={skill.id}
                skill={{
                  id: skill.id,
                  name: skill.name,
                  version: "latest",
                  author: skill.author.name || "anonymous",
                  description: skill.description,
                  downloads: skill.downloads,
                  rating: skill.ratingAvg,
                  ratingCount: skill.ratingCount,
                  securityStatus: "passed",
                  supportedAgents: skill.supportedAgents,
                  installCommand: `skillshub install @${skill.slug}`,
                }}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 text-muted-foreground font-mono text-sm">
            <span className="text-primary">$</span> 该分类下暂无 Skills
          </div>
        )}

        {/* 分页 */}
        {totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-8 font-mono text-xs">
            {currentPage > 1 && (
              <button
                onClick={() => navigate(currentSlug, currentSort, currentPage - 1)}
                className="rounded border border-border px-3 py-1 text-muted-foreground hover:border-primary/50"
              >
                上一页
              </button>
            )}
            <span className="px-3 py-1 text-muted-foreground">
              {currentPage} / {totalPages}
            </span>
            {currentPage < totalPages && (
              <button
                onClick={() => navigate(currentSlug, currentSort, currentPage + 1)}
                className="rounded border border-border px-3 py-1 text-muted-foreground hover:border-primary/50"
              >
                下一页
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
