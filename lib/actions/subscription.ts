"use server"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { revalidatePath } from "next/cache"
import type { SubscriptionType } from "@prisma/client"

interface SubscribeInput {
  type: SubscriptionType
  targetId: string
}

interface SubscriptionResult {
  success?: boolean
  error?: string
}

export async function subscribe(input: SubscribeInput): Promise<SubscriptionResult> {
  const session = await auth()
  if (!session?.user?.id) {
    return { error: "请先登录" }
  }

  if (!input.targetId?.trim()) {
    return { error: "订阅目标不能为空" }
  }

  if (!["SKILL", "CATEGORY"].includes(input.type)) {
    return { error: "无效的订阅类型" }
  }

  // 验证目标存在
  if (input.type === "SKILL") {
    const skill = await prisma.skill.findUnique({ where: { id: input.targetId } })
    if (!skill) return { error: "Skill 不存在" }
    if (skill.visibility !== "PUBLIC" && skill.authorId !== session.user.id) {
      return { error: "Skill 不存在" }
    }
  } else {
    const category = await prisma.category.findUnique({ where: { id: input.targetId } })
    if (!category) return { error: "分类不存在" }
  }

  // 检查是否已订阅
  const existing = await prisma.subscription.findUnique({
    where: {
      userId_type_targetId: {
        userId: session.user.id,
        type: input.type,
        targetId: input.targetId,
      },
    },
  })

  if (existing) {
    return { error: "已订阅该目标" }
  }

  try {
    await prisma.subscription.create({
      data: {
        userId: session.user.id,
        type: input.type,
        targetId: input.targetId,
      },
    })

    revalidatePath("/dashboard/subscriptions")
    return { success: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : "订阅失败"
    return { error: message }
  }
}

export async function unsubscribe(subscriptionId: string): Promise<SubscriptionResult> {
  const session = await auth()
  if (!session?.user?.id) {
    return { error: "请先登录" }
  }

  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
  })

  if (!sub) {
    return { error: "订阅记录不存在" }
  }

  if (sub.userId !== session.user.id) {
    return { error: "无权操作" }
  }

  try {
    await prisma.subscription.delete({ where: { id: subscriptionId } })
    revalidatePath("/dashboard/subscriptions")
    return { success: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : "退订失败"
    return { error: message }
  }
}

export async function getMySubscriptions() {
  const session = await auth()
  if (!session?.user?.id) return []

  const subscriptions = await prisma.subscription.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  })

  // 手动查询关联的 Skill 信息（type=SKILL 时 targetId 指向 Skill）
  const skillTargetIds = subscriptions
    .filter((s) => s.type === "SKILL")
    .map((s) => s.targetId)

  const skills = skillTargetIds.length > 0
    ? await prisma.skill.findMany({
        where: { id: { in: skillTargetIds } },
        select: { id: true, name: true, slug: true, description: true },
      })
    : []

  const skillMap = new Map(skills.map((s) => [s.id, s]))

  return subscriptions.map((sub) => ({
    ...sub,
    skill: sub.type === "SKILL" ? skillMap.get(sub.targetId) ?? null : null,
  }))
}

/**
 * 通知订阅者（新版本发布时调用）
 * 返回需要通知的用户 ID 列表
 */
export async function notifySubscribers(
  skillId: string,
  _newVersion: string
): Promise<string[]> {
  const subscriptions = await prisma.subscription.findMany({
    where: { type: "SKILL", targetId: skillId },
    select: { userId: true, user: { select: { email: true } } },
  })

  // 实际生产环境中这里会调用 Resend 发送邮件
  // 当前返回需要通知的用户 ID 列表
  return subscriptions.map((s) => s.userId)
}
