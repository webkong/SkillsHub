"use client"

import { useState, useTransition } from "react"
import { toggleFavorite } from "@/lib/actions/favorite"
import { useI18n } from "@/lib/i18n/context"

export function RemoveFavoriteButton({ skillId }: { skillId: string }) {
  const [isPending, startTransition] = useTransition()
  const [removed, setRemoved] = useState(false)
  const { t } = useI18n()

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
      {isPending ? "..." : t.favorite.remove}
    </button>
  )
}
