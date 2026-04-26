import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import Link from "next/link"
import { redirect } from "next/navigation"
import { notFound } from "next/navigation"
import { TerminalWindow } from "@/components/terminal/terminal-window"
import { SkillDetailClient } from "./skill-detail-client"

export const dynamic = "force-dynamic"

interface Props {
  params: { id: string }
}

export default async function SkillDetailPage({ params }: Props) {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const role = (session.user as unknown as { role: string }).role ?? "USER"
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return (
      <TerminalWindow title="skills/detail">
        <p className="text-destructive">$ error: 需要 Developer 角色才能编辑 Skill</p>
      </TerminalWindow>
    )
  }

  const skill = await prisma.skill.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      name: true,
      description: true,
      content: true,
      authorId: true,
      isPublished: true,
      versions: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          version: true,
          changelog: true,
          packageUrl: true,
          isActive: true,
          createdAt: true,
        },
      },
    },
  })

  if (!skill) notFound()

  if (skill.authorId !== session.user.id) {
    return (
      <TerminalWindow title="skills/detail">
        <p className="text-destructive">$ error: 只有 Skill 作者才能编辑</p>
      </TerminalWindow>
    )
  }

  const versions = skill.versions.map((v) => ({
    ...v,
    createdAt: v.createdAt.toISOString(),
  }))

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/skills"
        className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        ← 返回 Skill 管理
      </Link>

      <TerminalWindow title={`skills/${skill.name}`}>
        <p className="text-primary">$ sklhub edit --skill {skill.name}</p>
        <p className="text-muted-foreground">编辑 Skill 信息、管理版本和发布状态。</p>
      </TerminalWindow>

      <SkillDetailClient
        skillId={skill.id}
        skillName={skill.name}
        currentContent={skill.content}
        versions={versions}
        isPublished={skill.isPublished}
      />
    </div>
  )
}
