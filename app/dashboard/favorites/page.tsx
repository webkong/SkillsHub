import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { redirect } from "next/navigation"
import Link from "next/link"
import { RemoveFavoriteButton } from "./favorites-client"

export const dynamic = "force-dynamic"

export default async function FavoritesPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const favorites = await prisma.favorite.findMany({
    where: { userId: session.user.id },
    include: {
      skill: {
        select: {
          id: true,
          name: true,
          description: true,
          downloads: true,
          ratingAvg: true,
          ratingCount: true,
          supportedAgents: true,
          author: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  })

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center gap-2 mb-6">
        <Link
          href="/dashboard"
          className="font-mono text-xs text-muted-foreground hover:text-foreground"
        >
          dashboard
        </Link>
        <span className="font-mono text-xs text-muted-foreground">/</span>
        <span className="font-mono text-xs text-foreground">favorites</span>
      </div>

      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 我的收藏 ─────────────────────────────────"}
      </h1>

      {favorites.length === 0 ? (
        <div className="rounded border border-border bg-card p-8 text-center">
          <p className="font-mono text-sm text-muted-foreground">还没有收藏任何 Skill</p>
          <Link href="/" className="font-mono text-xs text-primary hover:underline mt-2 inline-block">
            去发现 →
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {favorites.map((fav) => (
            <div
              key={fav.id}
              className="rounded border border-border bg-card overflow-hidden hover:border-primary/50 transition-colors"
            >
              <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/50">
                <span className="w-2.5 h-2.5 rounded-full bg-[#28c840] shrink-0" />
                <Link
                  href={`/skills/${fav.skill.id}`}
                  className="font-mono text-sm text-foreground hover:text-primary truncate"
                >
                  {fav.skill.name}
                </Link>
                <span className="font-mono text-xs text-muted-foreground ml-auto">
                  @{fav.skill.author.name || "unknown"}
                </span>
              </div>
              <div className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-foreground/80 line-clamp-2">
                    {fav.skill.description}
                  </p>
                  <div className="flex items-center gap-4 mt-2 font-mono text-xs text-muted-foreground">
                    <span>⬇ {fav.skill.downloads}</span>
                    <span>⭐ {fav.skill.ratingAvg.toFixed(1)} ({fav.skill.ratingCount})</span>
                    <span>
                      {fav.skill.supportedAgents
                        .map((a) => a.charAt(0) + a.slice(1).toLowerCase())
                        .join(", ")}
                    </span>
                  </div>
                </div>
                <RemoveFavoriteButton skillId={fav.skill.id} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
