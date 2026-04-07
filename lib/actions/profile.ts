"use server"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { compare, hash } from "bcryptjs"
import { revalidatePath } from "next/cache"

export async function updateProfile(data: {
  name: string
  email: string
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

  await prisma.user.update({
    where: { id: userId },
    data: { name: data.name, email: data.email },
  })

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
