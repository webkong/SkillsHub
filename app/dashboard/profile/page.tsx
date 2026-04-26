import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { redirect } from "next/navigation"
import { ProfileClient } from "./profile-client"

export const dynamic = "force-dynamic"

export default async function ProfilePage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/auth/login")

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      usernameLocked: true,
      skillGroups: {
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, slug: true, description: true },
      },
    },
  })

  if (!user) redirect("/auth/login")

  return (
    <>
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 用户设置 ─────────────────────────────────"}
      </h1>
      <ProfileClient user={user} />
    </>
  )
}
