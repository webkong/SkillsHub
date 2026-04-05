import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { redirect } from "next/navigation"
import Link from "next/link"
import { TerminalWindow } from "@/components/terminal/terminal-window"

export const dynamic = "force-dynamic"

export default async function PublishPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const role = (session.user as unknown as { role: string }).role ?? "USER"
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <TerminalWindow title="publish">
          <p className="text-destructive">$ error: 需要 Developer 角色才能访问发布管理</p>
          <p className="text-muted-foreground mt-2">请联系管理员升级您的账户角色。</p>
        </TerminalWindow>
      </div>
    )
  }

  const skills = await prisma.skill.findMany({
    where: { authorId: session.user.id },
    include: {
      versions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { version: true },
      },
      _count: { select: { ratings: true } },
    },
    orderBy: { updatedAt: "desc" },
  })

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <TerminalWindow title="publish">
        <p className="text-primary">$ skillshub publish --list</p>
        <p className="text-muted-foreground">已发布 {skills.length} 个 Skill</p>
      </TerminalWindow>

      <div className="mt-6 flex justify-end">
        <Link
          href="/publish/new"
          className="rounded border border-primary bg-primary/10 px-4 py-2 font-mono text-sm text-primary hover:bg-primary/20 transition-colors"
        >
          + 发布新 Skill
        </Link>
      </div>

      <section className="mt-6">
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── 我的 Skills ─────────────────────────────────"}
        </h2>

        {skills.length === 0 ? (
          <div className="rounded border border-border bg-card p-6 text-center">
            <p className="font-mono text-sm text-muted-foreground">还没有发布任何 Skill</p>
            <Link
              href="/publish/new"
              className="font-mono text-xs text-primary hover:underline mt-2 inline-block"
            >
              发布第一个 Skill →
            </Link>
          </div>
        ) : (
          <div className="rounded border border-border bg-card overflow-hidden">
            {skills.map((skill) => {
              const latestVersion = skill.versions[0]?.version ?? "—"
              return (
                <div
                  key={skill.id}
                  className="flex items-center justify-between px-4 py-3 border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/skills/${skill.id}`}
                        className="font-mono text-sm text-primary hover:underline"
                      >
                        {skill.name}
                      </Link>
                      <span className="font-mono text-xs text-muted-foreground">
                        v{latestVersion}
                      </span>
                      <span
                        className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                          skill.isPublished
                            ? "bg-primary/10 text-primary"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {skill.isPublished ? "已发布" : "草稿"}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground truncate mt-0.5">
                      {skill.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 ml-4">
                    <span className="font-mono text-xs text-muted-foreground">⬇ {skill.downloads}</span>
                    <span className="font-mono text-xs text-muted-foreground">⭐ {skill.ratingAvg.toFixed(1)}</span>
                    <Link
                      href={`/publish/${skill.id}/edit`}
                      className="rounded border border-border px-2 py-0.5 font-mono text-xs text-muted-foreground hover:text-primary hover:border-primary transition-colors"
                    >
                      编辑
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
