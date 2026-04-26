import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { redirect } from "next/navigation"
import { TerminalWindow } from "@/components/terminal/terminal-window"
import { SkillsListClient } from "./skills-list-client"

export const dynamic = "force-dynamic"

interface Props {
  searchParams: { status?: string }
}

export default async function SkillsPage({ searchParams }: Props) {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const role = (session.user as unknown as { role: string }).role ?? "USER"
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return (
      <TerminalWindow title="skills">
        <p className="text-destructive">$ error: 需要 Developer 角色才能访问 Skill 管理</p>
        <p className="text-muted-foreground mt-2">请联系管理员升级您的账户角色。</p>
      </TerminalWindow>
    )
  }

  const status = searchParams.status
  const where: Record<string, unknown> = { authorId: session.user.id }
  if (status === "published") where.isPublished = true
  if (status === "draft") where.isPublished = false
  if (status === "private") where.visibility = "PRIVATE"
  if (status === "public") where.visibility = "PUBLIC"
  // "stopped" 在业务上等同于 isPublished=false，但这里我们用同一个字段
  // 设计上 draft 和 stopped 都是 isPublished=false，通过 UI 统一展示

  const skills = await prisma.skill.findMany({
    where,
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

  const serialized = skills.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    slug: s.slug,
    namespace: s.namespace,
    visibility: s.visibility,
    isPublished: s.isPublished,
    downloads: s.downloads,
    ratingAvg: s.ratingAvg,
    latestVersion: s.versions[0]?.version ?? "—",
  }))

  return (
    <div className="space-y-6">
      <TerminalWindow title="skills">
        <p className="text-primary">$ sklhub skills --list</p>
        <p className="text-muted-foreground">共 {skills.length} 个 Skill</p>
      </TerminalWindow>

      <SkillsListClient skills={serialized} currentStatus={status} />
    </div>
  )
}
