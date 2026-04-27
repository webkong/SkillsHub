import { prisma } from "@/lib/db"

export const NAMESPACE_PATTERN = /^[a-z][a-z0-9-]{2,30}$/

export function normalizeNamespace(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function validateNamespace(input: string): string | null {
  const normalized = normalizeNamespace(input)
  if (!NAMESPACE_PATTERN.test(normalized)) {
    return "只能使用 3-31 位小写字母、数字和连字符，且必须以字母开头"
  }
  if (["admin", "api", "auth", "dashboard", "skills", "skill", "publish", "search", "categories", "default"].includes(normalized)) {
    return "该命名空间为系统保留名称"
  }
  return null
}

export async function resolvePublishNamespace(
  userId: string,
  options: { namespaceType?: "user" | "group"; groupId?: string | null }
): Promise<{ namespace?: string; groupId?: string | null; error?: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true },
  })

  if (!user?.username) {
    return { error: "发布 Skill 前请先设置用户名，发布路径将使用 @username/skill" }
  }

  if (options.namespaceType === "group") {
    if (!options.groupId) return { error: "请选择发布分组" }
    const group = await prisma.skillGroup.findFirst({
      where: { id: options.groupId, ownerId: userId },
      select: { id: true, slug: true },
    })
    if (!group) return { error: "分组不存在或无权使用该分组发布" }
    return { namespace: group.slug, groupId: group.id }
  }

  return { namespace: user.username, groupId: null }
}
