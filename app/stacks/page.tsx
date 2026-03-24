import { prisma } from "@/lib/db"
import Link from "next/link"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Skill Stacks - SkillsHub",
  description: "浏览预配置的 Skill 组合包，针对特定场景一次性获取所有需要的 Skill",
}

export default async function StacksPage() {
  const stacks = await prisma.skillStack.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { items: true } },
    },
  })

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── Skill Stacks ─────────────────────────────"}
      </h1>

      {stacks.length === 0 ? (
        <div className="rounded border border-border bg-card p-8 text-center">
          <p className="font-mono text-sm text-muted-foreground">
            $ ls stacks/
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            暂无 Skill Stack，等待开发者创建...
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {stacks.map((stack) => (
            <Link
              key={stack.id}
              href={`/stacks/${stack.id}`}
              className="group rounded border border-border bg-card overflow-hidden hover:border-primary/50 transition-colors"
            >
              {/* 标题栏 */}
              <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/50">
                <span className="w-2.5 h-2.5 rounded-full bg-accent shrink-0" />
                <span className="font-mono text-sm text-foreground truncate">
                  {stack.name}
                </span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">
                  📦 {stack._count.items} skills
                </span>
              </div>

              {/* 内容 */}
              <div className="p-4">
                <p className="text-sm text-foreground/80 line-clamp-2">
                  {stack.description || "暂无描述"}
                </p>
                <div className="mt-3 font-mono text-xs text-muted-foreground">
                  <span className="text-primary">$</span> skillshub install --stack {stack.slug}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
