"use server"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { generateSlug } from "@/lib/skill-utils"
import { revalidatePath } from "next/cache"

interface CreateStackInput {
  name: string
  description: string
  items: { skillId: string; note?: string }[]
}

interface CreateStackResult {
  success?: boolean
  stackId?: string
  error?: string
}

export async function createStack(input: CreateStackInput): Promise<CreateStackResult> {
  const session = await auth()
  if (!session?.user?.id) {
    return { error: "请先登录" }
  }

  const role = (session.user as unknown as { role: string }).role ?? "USER"
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return { error: "需要 Developer 角色才能创建 Stack" }
  }

  if (!input.name?.trim()) {
    return { error: "Stack 名称不能为空" }
  }
  if (!input.items?.length) {
    return { error: "Stack 至少需要包含一个 Skill" }
  }

  const slug = generateSlug(input.name) || `stack-${Date.now()}`

  const existing = await prisma.skillStack.findUnique({ where: { slug } })
  if (existing) {
    return { error: `Stack "${input.name}" 已存在` }
  }

  // 验证所有 skillId 存在
  const skillIds = input.items.map((i) => i.skillId)
  const skills = await prisma.skill.findMany({
    where: { id: { in: skillIds } },
    select: { id: true },
  })
  const validIds = new Set(skills.map((s) => s.id))
  const invalid = skillIds.filter((id) => !validIds.has(id))
  if (invalid.length > 0) {
    return { error: `以下 Skill ID 不存在: ${invalid.join(", ")}` }
  }

  try {
    const stack = await prisma.skillStack.create({
      data: {
        name: input.name.trim(),
        slug,
        description: input.description?.trim() || "",
        authorId: session.user.id,
        items: {
          create: input.items.map((item, index) => ({
            skillId: item.skillId,
            note: item.note || null,
            order: index,
          })),
        },
      },
    })

    revalidatePath("/stacks")
    revalidatePath("/")
    return { success: true, stackId: stack.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : "创建失败，请稍后重试"
    return { error: message }
  }
}
