"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { RankingList, type RankedSkill } from "@/components/ranking-list"

type Dimension = "downloads" | "rating" | "newest"

const tabs: { key: Dimension; label: string }[] = [
  { key: "downloads", label: "🔥 下载量" },
  { key: "rating", label: "⭐ 评分" },
  { key: "newest", label: "🆕 最新发布" },
]

interface RankingsClientProps {
  data: Record<Dimension, RankedSkill[]>
}

export function RankingsClient({ data }: RankingsClientProps) {
  const [active, setActive] = useState<Dimension>("downloads")

  return (
    <div>
      {/* Tab 切换 */}
      <div className="flex gap-1 mb-6">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActive(tab.key)}
            className={cn(
              "rounded px-4 py-2 font-mono text-xs transition-colors",
              active === tab.key
                ? "bg-primary text-primary-foreground"
                : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 榜单列表 */}
      <RankingList items={data[active]} dimension={active} highlightTop={3} />
    </div>
  )
}
