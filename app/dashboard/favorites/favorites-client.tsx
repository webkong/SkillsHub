"use client"

import { useState, useTransition } from "react"
import { toggleFavorite } from "@/lib/actions/favorite"

export function RemoveFavoriteButton({ skillId }: { skillId: string }) {
  const [isPending, startTransition] = useTransition()
  const [removed, setRemoved] = useState(false)

  if (removed) return null

  return (
    <button
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          const result = await toggleFavorite(skillId)
          if (!result.error) setRemoved(true)
        })
      }}
      className="shrink-0 rounded border border-border px-3 py-1 font-mono text-xs text-muted-foreground hover:border-destructive hover:text-destructive transition-colors disabled:opacity-50"
    >
      {isPending ? "..." : "取消收藏"}
    </button>
  )
}
