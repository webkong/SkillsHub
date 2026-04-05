"use client"

import { useRouter } from "next/navigation"
import { CategoryTree } from "@/components/category-tree"
import { cn } from "@/lib/utils"
import { skillUrl } from "@/lib/skill-url"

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
  descriptionZh: string | null
  downloads: number
  stars: number
  githubStars: number | null
  author: string | null
  version: string | null
  category: { name: string; slug: string } | null
  createdAt: Date
}

const sortOptions = [
  { value: "downloads", label: "下载量" },
  { value: "createdAt", label: "最新" },
] as const

function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}万`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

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
    router.push(`/categories/${slug}?sort=${sort || currentSort}&page=${page || 1}`)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8">
      <div className="rounded border border-border bg-card p-4 h-fit lg:sticky lg:top-20">
        <CategoryTree
          categories={categories}
          selectedSlug={currentSlug}
          onSelect={(slug) => navigate(slug)}
        />
      </div>

      <div>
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

        {skills.length > 0 ? (
          <div className="rounded border border-border bg-card overflow-hidden">
            {skills.map((skill) => {
              const desc = skill.descriptionZh || skill.description
              const author = skill.author?.replace(/^@/, "") || "unknown"
              return (
                <a
                  key={skill.id}
                  href={skillUrl(skill.author, skill.slug)}
                  className="flex items-center gap-4 px-4 py-3 border-b border-border last:border-b-0 transition-colors hover:bg-muted/50"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm text-foreground truncate">{skill.name}</span>
                      {skill.version && (
                        <span className="text-xs text-muted-foreground font-mono">v{skill.version}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-muted-foreground font-mono">@{author}</span>
                      <span className="text-xs text-muted-foreground truncate">{desc}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs text-muted-foreground">
                    <div>⬇ {formatNum(skill.downloads)}</div>
                    {skill.githubStars != null && skill.githubStars > 0 && (
                      <div>⭐ {formatNum(skill.githubStars)}</div>
                    )}
                  </div>
                </a>
              )
            })}
          </div>
        ) : (
          <div className="text-center py-16 text-muted-foreground font-mono text-sm">
            <span className="text-primary">$</span> 该分类下暂无 Skills
          </div>
        )}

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
