"use client"

import { useState } from "react"
import Link from "next/link"
import { unsubscribe } from "@/lib/actions/subscription"
import { useI18n } from "@/lib/i18n/context"

interface Subscription {
  id: string
  type: string
  targetId: string
  createdAt: Date
  skill: { id: string; name: string; slug: string; namespace: string; description: string } | null
}

export function SubscriptionsClient({
  subscriptions: initial,
}: {
  subscriptions: Subscription[]
}) {
  const [subscriptions, setSubscriptions] = useState(initial)
  const [loading, setLoading] = useState<string | null>(null)
  const { t } = useI18n()

  async function handleUnsubscribe(id: string) {
    setLoading(id)
    const result = await unsubscribe(id)
    if (result.success) {
      setSubscriptions((prev) => prev.filter((s) => s.id !== id))
    }
    setLoading(null)
  }

  if (subscriptions.length === 0) {
    return (
      <div className="rounded border border-border bg-card p-8 text-center">
        <p className="font-mono text-sm text-muted-foreground">
          $ ls subscriptions/
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{t.dashboard.noSubscriptions}</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {subscriptions.map((sub) => (
        <div
          key={sub.id}
          className="rounded border border-border bg-card overflow-hidden"
        >
          <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/50">
            <span className="w-2.5 h-2.5 rounded-full bg-accent shrink-0" />
            <span className="font-mono text-xs text-muted-foreground">
              {sub.type === "SKILL" ? t.subscription.skill : t.subscription.category}
            </span>
            {sub.skill && (
              <Link
                href={`/skills/${sub.skill.namespace}/${sub.skill.slug}`}
                className="font-mono text-sm text-foreground hover:text-primary transition-colors truncate"
              >
                {sub.skill.name}
              </Link>
            )}
            <button
              onClick={() => handleUnsubscribe(sub.id)}
              disabled={loading === sub.id}
              className="ml-auto font-mono text-xs text-red-400 hover:text-red-300 transition-colors disabled:opacity-50"
            >
              {loading === sub.id ? t.subscription.unsubscribing : t.subscription.unsubscribe}
            </button>
          </div>
          {sub.skill && (
            <div className="p-4">
              <p className="text-sm text-foreground/80 line-clamp-2">
                {sub.skill.description}
              </p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
