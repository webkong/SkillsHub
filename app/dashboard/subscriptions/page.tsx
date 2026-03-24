import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { redirect } from "next/navigation"
import Link from "next/link"
import { SubscriptionsClient } from "./subscriptions-client"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "我的订阅 - SkillsHub",
}

export default async function SubscriptionsPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const rawSubscriptions = await prisma.subscription.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  })

  const skillTargetIds = rawSubscriptions
    .filter((s) => s.type === "SKILL")
    .map((s) => s.targetId)

  const skills = skillTargetIds.length > 0
    ? await prisma.skill.findMany({
        where: { id: { in: skillTargetIds } },
        select: { id: true, name: true, slug: true, description: true },
      })
    : []

  const skillMap = new Map(skills.map((s) => [s.id, s]))

  const subscriptions = rawSubscriptions.map((sub) => ({
    ...sub,
    skill: sub.type === "SKILL" ? skillMap.get(sub.targetId) ?? null : null,
  }))

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 我的订阅 ─────────────────────────────────"}
      </h1>

      <div className="mb-4">
        <Link
          href="/dashboard"
          className="font-mono text-xs text-muted-foreground hover:text-primary transition-colors"
        >
          ← 返回个人中心
        </Link>
      </div>

      <SubscriptionsClient subscriptions={subscriptions} />
    </div>
  )
}
