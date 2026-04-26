import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { redirect } from "next/navigation"
import Link from "next/link"
import { TerminalWindow } from "@/components/terminal/terminal-window"

export const dynamic = "force-dynamic"

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const userId = session.user.id

  const [favoriteCount, publishedCount, subscriptionCount, recentFavorites] = await Promise.all([
    prisma.favorite.count({
      where: {
        userId,
        skill: { OR: [{ visibility: "PUBLIC", isPublished: true }, { authorId: userId }] },
      },
    }),
    prisma.skill.count({ where: { authorId: userId } }),
    prisma.subscription.count({ where: { userId } }),
    prisma.favorite.findMany({
      where: {
        userId,
        skill: { OR: [{ visibility: "PUBLIC", isPublished: true }, { authorId: userId }] },
      },
      include: {
        skill: {
          select: {
            id: true,
            name: true,
            slug: true,
            namespace: true,
            description: true,
            downloads: true,
            ratingAvg: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ])

  const displayName = session.user.name || session.user.email || "用户"
  const userRole = (session.user as unknown as { role: string }).role ?? "USER"

  return (
    <div className="space-y-8">
      <TerminalWindow title="dashboard">
        <div className="space-y-1">
          <p className="text-primary">$ whoami</p>
          <p className="text-foreground/80">{displayName}</p>
          <p className="text-muted-foreground text-xs">
            角色: {userRole === "DEVELOPER" ? "开发者" : userRole === "ADMIN" ? "管理员" : "用户"}
          </p>
        </div>
      </TerminalWindow>

      {/* 概览统计 */}
      <section>
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── 概览 ─────────────────────────────────────"}
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Link
            href="/dashboard/favorites"
            className="rounded border border-border bg-card p-4 hover:border-primary/50 transition-colors"
          >
            <div className="font-mono text-2xl text-primary">{favoriteCount}</div>
            <div className="font-mono text-xs text-muted-foreground mt-1">⭐ 收藏</div>
          </Link>
          <Link
            href="/dashboard/skills"
            className="rounded border border-border bg-card p-4 hover:border-primary/50 transition-colors"
          >
            <div className="font-mono text-2xl text-accent">{publishedCount}</div>
            <div className="font-mono text-xs text-muted-foreground mt-1">📦 发布</div>
          </Link>
          <Link
            href="/dashboard/subscriptions"
            className="rounded border border-border bg-card p-4 hover:border-primary/50 transition-colors"
          >
            <div className="font-mono text-2xl text-secondary">{subscriptionCount}</div>
            <div className="font-mono text-xs text-muted-foreground mt-1">🔔 订阅</div>
          </Link>
        </div>
      </section>

      {/* 最近收藏 */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-mono text-sm text-muted-foreground">
            {"// ─── 最近收藏 ─────────────────────────────────"}
          </h2>
          {favoriteCount > 0 && (
            <Link
              href="/dashboard/favorites"
              className="font-mono text-xs text-primary hover:underline"
            >
              查看全部 →
            </Link>
          )}
        </div>
        {recentFavorites.length === 0 ? (
          <div className="rounded border border-border bg-card p-6 text-center">
            <p className="font-mono text-sm text-muted-foreground">还没有收藏任何 Skill</p>
            <Link href="/" className="font-mono text-xs text-primary hover:underline mt-2 inline-block">
              去发现 →
            </Link>
          </div>
        ) : (
          <div className="rounded border border-border bg-card overflow-hidden">
            {recentFavorites.map((fav) => (
              <Link
                key={fav.id}
                href={`/skills/${fav.skill.namespace}/${fav.skill.slug}`}
                className="flex items-center justify-between px-4 py-3 border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors"
              >
                <div className="min-w-0">
                  <span className="font-mono text-sm text-primary">{fav.skill.name}</span>
                  <p className="font-mono text-xs text-muted-foreground truncate mt-0.5">
                    {fav.skill.description}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-4 font-mono text-xs text-muted-foreground">
                  <span>⬇ {fav.skill.downloads}</span>
                  <span>⭐ {fav.skill.ratingAvg.toFixed(1)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
