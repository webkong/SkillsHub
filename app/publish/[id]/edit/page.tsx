import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { redirect } from "next/navigation"
import { notFound } from "next/navigation"
import { TerminalWindow } from "@/components/terminal/terminal-window"
import { EditSkillClient } from "./edit-client"

export const dynamic = "force-dynamic"

interface EditPageProps {
  params: { id: string }
}

export default async function EditSkillPage({ params }: EditPageProps) {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const role = (session.user as unknown as { role: string }).role ?? "USER"
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <TerminalWindow title="publish/edit">
          <p className="text-destructive">$ error: 需要 Developer 角色才能编辑 Skill</p>
        </TerminalWindow>
      </div>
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
      versions: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          version: true,
          changelog: true,
          isActive: true,
          createdAt: true,
        },
      },
    },
  })

  if (!skill) notFound()

  if (skill.authorId !== session.user.id) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <TerminalWindow title="publish/edit">
          <p className="text-destructive">$ error: 只有 Skill 作者才能编辑</p>
        </TerminalWindow>
      </div>
    )
  }

  const versions = skill.versions.map((v) => ({
    ...v,
    createdAt: v.createdAt.toISOString(),
  }))

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <TerminalWindow title={`publish/${skill.name}/edit`}>
        <p className="text-primary">$ skillshub edit --skill {skill.name}</p>
        <p className="text-muted-foreground">编辑 Skill 信息或提交新版本。</p>
      </TerminalWindow>

      <EditSkillClient
        skillId={skill.id}
        skillName={skill.name}
        currentContent={skill.content}
        versions={versions}
      />
    </div>
  )
}
