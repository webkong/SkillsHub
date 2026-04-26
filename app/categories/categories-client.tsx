"use client"

import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { skillUrl } from "@/lib/skill-url"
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
  { value: "downloads", labelKey: "downloads" as const },
  { value: "createdAt", labelKey: "newest" as const },
]

function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}万`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

interface Props {
  categories: CategoryData[]
  skills: SkillData[]
  total: number
  currentSort: string
  currentPage: number
}

export function CategoriesClient({ categories, skills, total, currentSort, currentPage }: Props) {
  const router = useRouter()
  const { t, locale } = useI18n()
  const totalPages = Math.ceil(total / 20)

  const navigate = (sort?: string, page?: number) => {
    router.push(`/categories?sort=${sort || currentSort}&page=${page || 1}`)
  }

  // 未分类放最后
  const sortedCategories = [...categories].sort((a, b) => {
    if (a.slug === "uncategorized") return 1
    if (b.slug === "uncategorized") return -1
    return 0
  })

  return (
    <div className="space-y-6">
      {/* 分类标签列表 */}
      <div className="flex flex-wrap gap-2">
        <button
          className="inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary/10 text-primary px-4 py-2 font-mono text-xs"
        >
          ALL
        </button>
        {sortedCategories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => router.push(`/categories/${cat.slug}`)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 font-mono text-xs transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-primary text-muted-foreground"
          >
            <span>{cat.icon || "📁"}</span>
            <span>{getCategoryName(t, cat.slug, cat.name)}</span>
            <span className="opacity-70">({cat.skillCount})</span>
          </button>
        ))}
      </div>

      {/* 排序 + 技能列表 */}
      <div className="max-w-6xl">
        <div className="flex items-center gap-2 mb-4 font-mono text-xs">
          <span className="text-muted-foreground">{t.category.sort}</span>
          {sortOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => navigate(opt.value)}
              className={cn(
                "rounded border px-3 py-1 transition-colors",
                currentSort === opt.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:border-primary/50"
              )}
            >
              {t.category[opt.labelKey]}
            </button>
          ))}
          <span className="ml-auto text-muted-foreground">{t.category.totalSkills.replace("{count}", String(total))}</span>
        </div>

        {skills.length > 0 ? (
          <div className="rounded border border-border bg-card overflow-hidden">
            {skills.map((skill) => {
              const desc = locale === "zh" ? (skill.descriptionZh || skill.description) : skill.description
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
            <span className="text-primary">$</span> {t.category.empty}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-8 font-mono text-xs">
            {currentPage > 1 && (
              <button
                onClick={() => navigate(currentSort, currentPage - 1)}
                className="rounded border border-border px-3 py-1 text-muted-foreground hover:border-primary/50"
              >
                {t.category.prevPage}
              </button>
            )}
            <span className="px-3 py-1 text-muted-foreground">
              {currentPage} / {totalPages}
            </span>
            {currentPage < totalPages && (
              <button
                onClick={() => navigate(currentSort, currentPage + 1)}
                className="rounded border border-border px-3 py-1 text-muted-foreground hover:border-primary/50"
              >
                {t.category.nextPage}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
