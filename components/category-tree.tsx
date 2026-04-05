"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/context"
import { getCategoryName } from "@/lib/i18n/category-name"

interface CategoryNode {
  id: string
  name: string
  slug: string
  icon: string | null
  skillCount: number
  children?: CategoryNode[]
}

interface CategoryTreeProps {
  categories: CategoryNode[]
  selectedSlug?: string
  onSelect: (slug: string) => void
  style?: "directory" | "tabs"
}

export function CategoryTree({ categories, selectedSlug, onSelect, style = "directory" }: CategoryTreeProps) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    // 默认展开包含选中项的父分类
    const set = new Set<string>()
    if (selectedSlug) {
      for (const cat of categories) {
        if (cat.slug === selectedSlug || cat.children?.some((c) => c.slug === selectedSlug)) {
          set.add(cat.slug)
        }
      }
    }
    return set
  })

  const toggle = (slug: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      next.has(slug) ? next.delete(slug) : next.add(slug)
      return next
    })
  }

  if (style === "tabs") {
    return (
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => onSelect(cat.slug)}
            className={cn(
              "rounded border px-3 py-1.5 font-mono text-xs transition-colors",
              selectedSlug === cat.slug
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
            )}
          >
            {cat.icon || "📁"} {getCategoryName(t, cat.slug, cat.name)} ({cat.skillCount})
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="font-mono text-sm">
      <div className="text-muted-foreground mb-2">📂 categories/</div>
      {categories.map((cat, i) => {
        const isLast = i === categories.length - 1
        const isOpen = expanded.has(cat.slug)
        const hasChildren = cat.children && cat.children.length > 0

        return (
          <div key={cat.id}>
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">{isLast ? "└── " : "├── "}</span>
              <button
                onClick={() => {
                  if (hasChildren) toggle(cat.slug)
                  onSelect(cat.slug)
                }}
                className={cn(
                  "flex items-center gap-1 hover:text-primary transition-colors",
                  selectedSlug === cat.slug ? "text-primary" : "text-foreground"
                )}
              >
                <span>{isOpen ? "📂" : "📁"}</span>
                <span>{cat.slug}/</span>
              </button>
              <span className="text-muted-foreground ml-2">({cat.skillCount} skills)</span>
            </div>

            {hasChildren && isOpen && (
              <div className={cn("ml-4", !isLast && "border-l border-border/50")}>
                {cat.children!.map((child, j) => {
                  const isChildLast = j === cat.children!.length - 1
                  return (
                    <div key={child.id} className="flex items-center gap-1 pl-2">
                      <span className="text-muted-foreground">{isChildLast ? "└── " : "├── "}</span>
                      <button
                        onClick={() => onSelect(child.slug)}
                        className={cn(
                          "flex items-center gap-1 hover:text-primary transition-colors",
                          selectedSlug === child.slug ? "text-primary" : "text-foreground"
                        )}
                      >
                        <span>📁</span>
                        <span>{child.slug}/</span>
                      </button>
                      <span className="text-muted-foreground ml-2">({child.skillCount} skills)</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
