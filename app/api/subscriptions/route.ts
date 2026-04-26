import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 })
  }

  const subscriptions = await prisma.subscription.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  })

  const skillTargetIds = subscriptions
    .filter((s) => s.type === "SKILL")
    .map((s) => s.targetId)

  const skills = skillTargetIds.length > 0
    ? await prisma.skill.findMany({
        where: {
          id: { in: skillTargetIds },
          OR: [{ visibility: "PUBLIC", isPublished: true }, { authorId: session.user.id }],
        },
        select: { id: true, name: true, slug: true, namespace: true, description: true },
      })
    : []

  const skillMap = new Map(skills.map((s) => [s.id, s]))

  const result = subscriptions.map((sub) => ({
    ...sub,
    skill: sub.type === "SKILL" ? skillMap.get(sub.targetId) ?? null : null,
  }))

  return NextResponse.json({ subscriptions: result })
}

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 })
  }

  const body = await request.json()
  const { type, targetId } = body as { type?: string; targetId?: string }

  if (!type || !targetId) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 })
  }

  if (!["SKILL", "CATEGORY"].includes(type)) {
    return NextResponse.json({ error: "无效的订阅类型" }, { status: 400 })
  }

  try {
    const subscription = await prisma.subscription.create({
      data: {
        userId: session.user.id,
        type: type as "SKILL" | "CATEGORY",
        targetId,
      },
    })
    return NextResponse.json({ subscription }, { status: 201 })
  } catch {
    return NextResponse.json({ error: "订阅失败，可能已订阅" }, { status: 409 })
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 })
  }

  let id: string | undefined
  try {
    const body = await request.json()
    id = body.id
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 })
  }

  if (!id) {
    return NextResponse.json({ error: "缺少订阅 ID" }, { status: 400 })
  }

  const sub = await prisma.subscription.findUnique({ where: { id } })
  if (!sub || sub.userId !== session.user.id) {
    return NextResponse.json({ error: "订阅不存在或无权操作" }, { status: 404 })
  }

  await prisma.subscription.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
