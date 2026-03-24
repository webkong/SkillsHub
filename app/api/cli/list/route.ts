import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 })
  }

  // CLI list 返回用户信息，实际已安装列表存储在本地
  return NextResponse.json({
    userId: session.user.id,
    email: (session.user as { email?: string }).email,
  })
}
