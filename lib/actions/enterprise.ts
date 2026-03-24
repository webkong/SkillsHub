"use server"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { revalidatePath } from "next/cache"
import type { TeamRole } from "@prisma/client"

// ─── 权限矩阵 ────────────────────────────────────────

const ROLE_PERMISSIONS: Record<TeamRole, Set<string>> = {
  ADMIN: new Set([
    "manage_members",
    "invite_members",
    "remove_members",
    "assign_roles",
    "manage_skills",
    "publish_skills",
    "view_skills",
    "view_stats",
  ]),
  DEVELOPER: new Set([
    "manage_skills",
    "publish_skills",
    "view_skills",
    "view_stats",
  ]),
  MEMBER: new Set(["view_skills", "view_stats"]),
}

export function hasPermission(role: TeamRole, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false
}

// ─── 团队成员管理 ─────────────────────────────────────

export async function getTeamMembers(teamId: string) {
  const session = await auth()
  if (!session?.user?.id) return { error: "请先登录" }

  const member = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: session.user.id } },
  })

  if (!member) return { error: "您不是该团队成员" }

  const members = await prisma.teamMember.findMany({
    where: { teamId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  })

  return { members, currentRole: member.role }
}

export async function inviteMember(
  teamId: string,
  email: string,
  role: TeamRole
): Promise<{ success?: boolean; error?: string }> {
  const session = await auth()
  if (!session?.user?.id) return { error: "请先登录" }

  const currentMember = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: session.user.id } },
  })

  if (!currentMember || !hasPermission(currentMember.role, "invite_members")) {
    return { error: "无权邀请成员" }
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) return { error: "用户不存在" }

  const existing = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: user.id } },
  })
  if (existing) return { error: "该用户已是团队成员" }

  await prisma.teamMember.create({
    data: { teamId, userId: user.id, role },
  })

  revalidatePath(`/enterprise/team/${teamId}`)
  return { success: true }
}

export async function updateMemberRole(
  teamId: string,
  targetUserId: string,
  newRole: TeamRole
): Promise<{ success?: boolean; error?: string }> {
  const session = await auth()
  if (!session?.user?.id) return { error: "请先登录" }

  const currentMember = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: session.user.id } },
  })

  if (!currentMember || !hasPermission(currentMember.role, "assign_roles")) {
    return { error: "无权修改角色" }
  }

  await prisma.teamMember.update({
    where: { teamId_userId: { teamId, userId: targetUserId } },
    data: { role: newRole },
  })

  revalidatePath(`/enterprise/team/${teamId}`)
  return { success: true }
}

// ─── 团队使用统计 ─────────────────────────────────────

export async function getTeamStats(teamId: string) {
  const session = await auth()
  if (!session?.user?.id) return { error: "请先登录" }

  const member = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: session.user.id } },
  })

  if (!member || !hasPermission(member.role, "view_stats")) {
    return { error: "无权查看统计" }
  }

  const memberCount = await prisma.teamMember.count({ where: { teamId } })

  return {
    memberCount,
    teamId,
  }
}
