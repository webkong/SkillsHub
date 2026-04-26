import { prisma } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params

  const stack = await prisma.skillStack.findUnique({
    where: { slug },
    include: {
      items: {
        where: { skill: { isPublished: true, visibility: "PUBLIC" } },
        orderBy: { order: "asc" },
        include: {
          skill: {
            select: {
              name: true,
              slug: true,
              namespace: true,
              versions: {
                where: { isActive: true },
                orderBy: { createdAt: "desc" },
                take: 1,
                select: { version: true },
              },
            },
          },
        },
      },
    },
  })

  if (!stack) {
    return NextResponse.json({ error: `Stack "${slug}" 未找到` }, { status: 404 })
  }

  return NextResponse.json({
    id: stack.id,
    name: stack.name,
    slug: stack.slug,
    items: stack.items.map((item) => ({
      skillId: item.skillId,
      skillName: `${item.skill.namespace}/${item.skill.slug}`,
      version: item.skill.versions[0]?.version || "latest",
    })),
  })
}
