import { prisma } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"
import { compare } from "bcryptjs"

export async function POST(request: NextRequest) {
  const body = await request.json()
  const { email, password } = body as { email?: string; password?: string }

  if (!email || !password) {
    return NextResponse.json({ error: "缺少邮箱或密码" }, { status: 400 })
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user?.password) {
    return NextResponse.json({ error: "认证失败" }, { status: 401 })
  }

  const valid = await compare(password, user.password)
  if (!valid) {
    return NextResponse.json({ error: "认证失败" }, { status: 401 })
  }

  // 简化版 token（生产环境应使用 JWT）
  return NextResponse.json({
    token: Buffer.from(`${user.id}:${Date.now()}`).toString("base64"),
    userId: user.id,
    email: user.email,
  })
}
