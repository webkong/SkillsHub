"use server"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"

export interface ProStatus {
  isPro: boolean
  status?: string
  expiresAt?: Date
}

export async function getProStatus(): Promise<ProStatus> {
  const session = await auth()
  if (!session?.user?.id) return { isPro: false }

  const membership = await prisma.proMembership.findUnique({
    where: { userId: session.user.id },
  })

  if (!membership) return { isPro: false }

  const isActive =
    membership.status === "ACTIVE" && membership.expiresAt > new Date()

  return {
    isPro: isActive,
    status: membership.status,
    expiresAt: membership.expiresAt,
  }
}

/**
 * 检查用户是否有 Pro 权限（用于中间件/API 保护）
 */
export async function requirePro(): Promise<{ allowed: boolean; error?: string }> {
  const session = await auth()
  if (!session?.user?.id) {
    return { allowed: false, error: "请先登录" }
  }

  const membership = await prisma.proMembership.findUnique({
    where: { userId: session.user.id },
  })

  if (!membership || membership.status !== "ACTIVE" || membership.expiresAt <= new Date()) {
    return { allowed: false, error: "需要 Pro 会员才能使用此功能" }
  }

  return { allowed: true }
}

/**
 * AI 自动评测报告（Pro 专属）
 */
export async function getAiEvaluationReport(skillId: string) {
  const proCheck = await requirePro()
  if (!proCheck.allowed) {
    return { error: proCheck.error }
  }

  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    include: {
      securityReports: { orderBy: { createdAt: "desc" }, take: 1 },
      versions: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  })

  if (!skill) return { error: "Skill 不存在" }

  // 生成评测报告
  return {
    skillId: skill.id,
    skillName: skill.name,
    overallScore: Math.min(5, skill.ratingAvg + 0.5),
    securityScore: skill.securityReports[0]?.passed ? "通过" : "未通过",
    versionActivity: skill.versions.length,
    recommendation: skill.ratingAvg >= 4 ? "推荐使用" : "建议观望",
  }
}
