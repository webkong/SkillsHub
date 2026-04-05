"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { skillUrl } from "@/lib/skill-url"
import { useI18n } from "@/lib/i18n/context"

type Dimension = "featured" | "hot" | "downloads" | "newest"

const tabs: { key: Dimension; labelKey: "featured" | "hot" | "allDownloads" | "newest" }[] = [
  { key: "featured", labelKey: "featured" },
  { key: "hot", labelKey: "hot" },
  { key: "downloads", labelKey: "allDownloads" },
  { key: "newest", labelKey: "newest" },
]

interface RankedItem {
  rank: number
  id: string
  name: string
  slug: string
  description: string
  author: string
  version: string | null
  downloads: number
  stars: number
  githubStars: number | null
  githubUrl: string | null
  createdAt: string
  categoryName: string | null
}

function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}万`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

export function RankingsClient() {
  const searchParams = useSearchParams()
  const initialTab = (searchParams.get("tab") as Dimension) || "featured"
  const { t } = useI18n()

  const [active, setActive] = useState<Dimension>(initialTab)
  const [items, setItems] = useState<RankedItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const loaderRef = useRef<HTMLDivElement>(null)

  const fetchPage = useCallback(async (dim: Dimension, p: number, append: boolean) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/rankings?dimension=${dim}&page=${p}&pageSize=20`)
      if (!res.ok) return
      const data = await res.json()
      setItems((prev) => append ? [...prev, ...data.items] : data.items)
      setHasMore(data.hasMore)
      setPage(p)
    } finally {
      setLoading(false)
      setInitialLoading(false)
    }
  }, [])

  // 切换 tab 时重新加载
  useEffect(() => {
    setItems([])
    setPage(1)
    setHasMore(true)
    setInitialLoading(true)
    fetchPage(active, 1, false)
  }, [active, fetchPage])

  // 滚动加载
  useEffect(() => {
    if (!loaderRef.current || !hasMore || loading) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          fetchPage(active, page + 1, true)
        }
      },
      { threshold: 0.1 }
    )
    observer.observe(loaderRef.current)
    return () => observer.disconnect()
  }, [hasMore, loading, active, page, fetchPage])

  const handleTabChange = (dim: Dimension) => {
    setActive(dim)
    window.history.replaceState(null, "", `/rankings?tab=${dim}`)
  }

  return (
    <div>
      <div className="flex gap-1 mb-6 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => handleTabChange(tab.key)}
            className={cn(
              "rounded px-4 py-2 font-mono text-xs transition-colors whitespace-nowrap",
              active === tab.key
                ? "bg-primary text-primary-foreground"
                : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t.rankings[tab.labelKey]}
          </button>
        ))}
      </div>

      {initialLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 text-center font-mono text-sm text-muted-foreground">
          {t.rankings.empty}
        </div>
      ) : (
        <div className="rounded border border-border bg-card overflow-hidden">
          {items.map((item) => {
            const isTop = item.rank <= 3
            return (
              <a
                key={`${item.id}-${item.rank}`}
                href={skillUrl(item.author, item.slug)}
                className={cn(
                  "flex items-center gap-4 px-4 py-3 border-b border-border last:border-b-0 transition-colors hover:bg-muted/50",
                  isTop && "bg-primary/5"
                )}
              >
                <span
                  className={cn(
                    "shrink-0 w-8 text-center font-mono text-sm font-bold",
                    isTop ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  #{item.rank}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cn("font-mono text-sm truncate", isTop && "text-primary")}>
                      {item.name}
                    </span>
                    {item.version && (
                      <span className="text-xs text-muted-foreground font-mono">v{item.version}</span>
                    )}
                    {item.categoryName && (
                      <span className="hidden sm:inline px-1.5 py-0.5 rounded text-xs font-mono bg-primary/10 text-primary">
                        {item.categoryName}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground font-mono">@{item.author}</span>
                    <span className="text-xs text-muted-foreground truncate hidden sm:inline">
                      {item.description}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-xs text-muted-foreground">
                  <div>⬇ {formatNum(item.downloads)}</div>
                  {item.githubStars != null && item.githubStars > 0 && (
                    <div>⭐ {formatNum(item.githubStars)}</div>
                  )}
                </div>
              </a>
            )
          })}
        </div>
      )}

      {/* 滚动加载触发器 */}
      <div ref={loaderRef} className="py-4 flex justify-center">
        {loading && !initialLoading && (
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        )}
        {!hasMore && items.length > 0 && (
          <span className="font-mono text-xs text-muted-foreground">{t.rankings.loadedAll}</span>
        )}
      </div>
    </div>
  )
}
