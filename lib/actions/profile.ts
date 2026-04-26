"use server"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { compare, hash } from "bcryptjs"
import { revalidatePath } from "next/cache"
import { normalizeNamespace, validateNamespace } from "@/lib/skill-namespace"

export async function updateProfile(data: {
  name: string
  email: string
  username?: string
}): Promise<{ success?: boolean; error?: string }> {
  const session = await auth()
  if (!session?.user?.id) {
    return { error: "请先登录" }
  }

  const userId = session.user.id

  // 校验邮箱唯一性（排除自身）
  const existing = await prisma.user.findFirst({
    where: { email: data.email, NOT: { id: userId } },
  })
  if (existing) {
    return { error: "该邮箱已被注册" }
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true, usernameLocked: true },
  })
  if (!currentUser) return { error: "用户不存在" }

  const nextUsername = data.username?.trim() ? normalizeNamespace(data.username) : currentUser.username
  if (!currentUser.username && nextUsername) {
    const namespaceError = validateNamespace(nextUsername)
    if (namespaceError) return { error: namespaceError }
    const usedByUser = await prisma.user.findFirst({
      where: { username: nextUsername, NOT: { id: userId } },
      select: { id: true },
    })
    if (usedByUser) return { error: "该用户名已被占用" }
    const usedByGroup = await prisma.skillGroup.findUnique({
      where: { slug: nextUsername },
      select: { id: true },
    })
    if (usedByGroup) return { error: "该用户名已被分组占用" }
  }
  if (currentUser.username && nextUsername && nextUsername !== currentUser.username) {
    return { error: "用户名一经设置不可修改" }
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      name: data.name,
      email: data.email,
      ...(nextUsername && !currentUser.username ? { username: nextUsername, usernameLocked: true } : {}),
    },
  })

  revalidatePath("/dashboard/profile")
  return { success: true }
}

export async function createSkillGroup(data: {
  name: string
  slug: string
  description?: string
}): Promise<{ success?: boolean; error?: string }> {
  const session = await auth()
  if (!session?.user?.id) return { error: "请先登录" }

  const slug = normalizeNamespace(data.slug)
  const namespaceError = validateNamespace(slug)
  if (namespaceError) return { error: namespaceError }
  if (!data.name.trim()) return { error: "分组名称不能为空" }

  const usedByUser = await prisma.user.findUnique({
    where: { username: slug },
    select: { id: true },
  })
  if (usedByUser) return { error: "该分组路径已被用户占用" }

  try {
    await prisma.skillGroup.create({
      data: {
        name: data.name.trim(),
        slug,
        description: data.description?.trim() || null,
        ownerId: session.user.id,
      },
    })
  } catch {
    return { error: "该分组路径已被占用" }
  }

  revalidatePath("/dashboard/profile")
  return { success: true }
}

export async function changePassword(data: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}): Promise<{ success?: boolean; error?: string }> {
  const session = await auth()
  if (!session?.user?.id) {
    return { error: "请先登录" }
  }

  if (data.newPassword !== data.confirmPassword) {
    return { error: "两次输入的密码不一致" }
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { password: true },
  })

  if (!user?.password) {
    return { error: "当前账户未设置密码" }
  }

  const isValid = await compare(data.currentPassword, user.password)
  if (!isValid) {
    return { error: "当前密码不正确" }
  }

  const hashed = await hash(data.newPassword, 10)
  await prisma.user.update({
    where: { id: session.user.id },
    data: { password: hashed },
  })

  return { success: true }
}
