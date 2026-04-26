import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 })
  }

  const [user, groups] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { username: true },
    }),
    prisma.skillGroup.findMany({
      where: { ownerId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, slug: true },
    }),
  ])

  return NextResponse.json({ username: user?.username ?? null, groups })
}
