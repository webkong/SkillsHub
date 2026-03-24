import { prisma } from "@/lib/db"
import { notFound } from "next/navigation"
import Link from "next/link"

export const dynamic = "force-dynamic"

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params
  const stack = await prisma.skillStack.findUnique({
    where: { id },
    select: { name: true },
  })
  if (!stack) return { title: "Stack 未找到 - SkillsHub" }
  return { title: `${stack.name} - Skill Stack - SkillsHub` }
}

export default async function StackDetailPage({ params }: Props) {
  const { id } = await params

  const stack = await prisma.skillStack.findUnique({
    where: { id },
    include: {
      items: {
        orderBy: { order: "asc" },
        include: {
          skill: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
              downloads: true,
              ratingAvg: true,
              ratingCount: true,
              supportedAgents: true,
              author: { select: { name: true, email: true } },
            },
          },
        },
      },
    },
  })

  if (!stack) notFound()

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── Skill Stack / " + stack.name + " ─────────────────"}
      </h1>

      {/* Stack 头部信息 */}
      <div className="rounded border border-border bg-card overflow-hidden mb-6">
        <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/50">
          <span className="w-2.5 h-2.5 rounded-full bg-accent shrink-0" />
          <span className="font-mono text-sm text-foreground">{stack.name}</span>
          <span className="ml-auto font-mono text-xs text-muted-foreground">
            📦 {stack.items.length} skills
          </span>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-sm text-foreground/80">
            {stack.description || "暂无描述"}
          </p>
          <div className="font-mono text-xs text-muted-foreground">
            <span className="text-primary">$</span> skillshub install --stack {stack.slug}
          </div>
        </div>
      </div>

      {/* 包含的 Skills 列表 */}
      <h2 className="font-mono text-sm text-muted-foreground mb-4">
        {"// ─── 包含的 Skills ─────────────────────────────"}
      </h2>

      <div className="space-y-3">
        {stack.items.map((item, index) => (
          <div
            key={item.id}
            className="rounded border border-border bg-card overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/50">
              <span className="font-mono text-xs text-muted-foreground w-6">
                #{index + 1}
              </span>
              <span className="w-2.5 h-2.5 rounded-full bg-[#28c840] shrink-0" />
              <Link
                href={`/skills/${item.skill.id}`}
                className="font-mono text-sm text-foreground hover:text-primary transition-colors truncate"
              >
                {item.skill.name}
              </Link>
              <span className="ml-auto flex items-center gap-3 font-mono text-xs text-muted-foreground">
                <span>⬇ {formatDownloads(item.skill.downloads)}</span>
                <span>⭐ {item.skill.ratingAvg.toFixed(1)}</span>
              </span>
            </div>

            <div className="p-4 space-y-2">
              <p className="text-sm text-foreground/80 line-clamp-2">
                {item.skill.description}
              </p>

              <div className="text-xs text-muted-foreground font-mono">
                @{item.skill.author.name || item.skill.author.email || "unknown"}
              </div>

              {/* Agent 标签 */}
              {item.skill.supportedAgents.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {item.skill.supportedAgents.map((agent) => (
                    <span
                      key={agent}
                      className="px-2 py-0.5 rounded text-xs font-mono bg-muted text-muted-foreground"
                    >
                      {agent.charAt(0) + agent.slice(1).toLowerCase()}
                    </span>
                  ))}
                </div>
              )}

              {/* 协作说明 */}
              {item.note && (
                <div className="mt-2 rounded bg-muted/50 border border-border px-3 py-2">
                  <span className="font-mono text-xs text-primary">// 协作说明：</span>
                  <p className="text-xs text-foreground/70 mt-1">{item.note}</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* 返回链接 */}
      <div className="mt-6">
        <Link
          href="/stacks"
          className="font-mono text-xs text-muted-foreground hover:text-primary transition-colors"
        >
          ← 返回 Stacks 列表
        </Link>
      </div>
    </div>
  )
}

function formatDownloads(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}
