"use client"

import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/context"

export interface RankedSkill {
  rank: number
  id: string
  name: string
  slug: string
  description: string
  downloads: number
  ratingAvg: number
  ratingCount: number
  createdAt: string
  author: string
}

export interface RankingListProps {
  items: RankedSkill[]
  dimension: "downloads" | "rating" | "newest"
  highlightTop?: number
}

function formatDownloads(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}w`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("zh-CN")
}

function getDimensionValue(item: RankedSkill, dimension: RankingListProps["dimension"]): string {
  switch (dimension) {
    case "downloads":
      return `⬇ ${formatDownloads(item.downloads)}`
    case "rating":
      return `⭐ ${item.ratingAvg.toFixed(1)} (${item.ratingCount})`
    case "newest":
      return `📅 ${formatDate(item.createdAt)}`
  }
}

export function RankingList({ items, dimension, highlightTop = 3 }: RankingListProps) {
  const { t } = useI18n()

  if (items.length === 0) {
    return (
      <div className="py-12 text-center font-mono text-sm text-muted-foreground">
        {t.rankingList.empty}
      </div>
    )
  }

  return (
    <div className="rounded border border-border bg-card overflow-hidden">
      {items.map((item) => {
        const isTop = item.rank <= highlightTop
        return (
          <a
            key={item.id}
            href={`/skills/${item.id}`}
            className={cn(
              "flex items-center gap-4 px-4 py-3 border-b border-border last:border-b-0 transition-colors hover:bg-muted/50",
              isTop && "bg-primary/5"
            )}
          >
            {/* 排名 */}
            <span
              className={cn(
                "shrink-0 w-8 text-center font-mono text-sm font-bold",
                isTop ? "text-primary" : "text-muted-foreground"
              )}
            >
              #{item.rank}
            </span>

            {/* 名称 + 作者 */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className={cn("font-mono text-sm truncate", isTop && "text-primary")}>
                  {item.name}
                </span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">@{item.author}</span>
            </div>

            {/* 指标数值 */}
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {getDimensionValue(item, dimension)}
            </span>
          </a>
        )
      })}
    </div>
  )
}
