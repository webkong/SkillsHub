import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

const RESERVED = new Set([
  "admin",
  "api",
  "auth",
  "dashboard",
  "skills",
  "skill",
  "publish",
  "search",
  "categories",
  "default",
])

const DEFAULT_SKILL_NAMESPACE = "default"
const resetLegacySkillsToDefault = process.env.RESET_LEGACY_SKILLS_TO_DEFAULT === "true"

function normalizeNamespace(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function isValidNamespace(input: string): boolean {
  return /^[a-z][a-z0-9-]{2,30}$/.test(input) && !RESERVED.has(input)
}

async function uniqueNamespace(base: string, used: Set<string>): Promise<string> {
  const normalized = normalizeNamespace(base)
  let candidate = isValidNamespace(normalized) ? normalized : ""
  if (!candidate) candidate = "user"

  if (!RESERVED.has(candidate) && !used.has(candidate)) {
    used.add(candidate)
    return candidate
  }

  const prefix = candidate.slice(0, 26).replace(/-+$/g, "") || "user"
  for (let i = 2; i < 10000; i++) {
    const next = `${prefix}-${i}`
    if (!RESERVED.has(next) && !used.has(next)) {
      used.add(next)
      return next
    }
  }

  throw new Error(`无法为 ${base} 生成唯一命名空间`)
}

async function main() {
  console.log("> Backfilling Skill namespaces and visibility")

  const [users, groups] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, email: true, name: true, username: true, usernameLocked: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.skillGroup.findMany({ select: { slug: true } }),
  ])

  const used = new Set(groups.map((group) => group.slug))
  for (const user of users) {
    if (user.username) used.add(user.username)
  }

  const userNamespaces = new Map<string, string>()
  let usersUpdated = 0

  for (const user of users) {
    if (user.username) {
      userNamespaces.set(user.id, user.username)
      if (!user.usernameLocked) {
        await prisma.user.update({
          where: { id: user.id },
          data: { usernameLocked: true },
        })
        usersUpdated++
      }
      continue
    }

    const emailPrefix = user.email.split("@")[0] || ""
    const base = normalizeNamespace(user.name || emailPrefix) || `user-${user.id.slice(-10)}`
    const username = await uniqueNamespace(base, used)
    await prisma.user.update({
      where: { id: user.id },
      data: { username, usernameLocked: true },
    })
    userNamespaces.set(user.id, username)
    usersUpdated++
  }

  const skills = await prisma.skill.findMany({
    select: {
      id: true,
      slug: true,
      namespace: true,
      authorId: true,
      isPublished: true,
      visibility: true,
      groupId: true,
    },
    orderBy: { createdAt: "asc" },
  })

  let skillsUpdated = 0
  for (const skill of skills) {
    const userNamespace = userNamespaces.get(skill.authorId)
    const namespace = resetLegacySkillsToDefault && !skill.groupId
      ? DEFAULT_SKILL_NAMESPACE
      : skill.namespace && skill.namespace !== "unknown"
        ? skill.namespace
        : skill.groupId
          ? skill.namespace || userNamespace || DEFAULT_SKILL_NAMESPACE
          : DEFAULT_SKILL_NAMESPACE
    const visibility = skill.isPublished ? "PUBLIC" : "PRIVATE"

    if (skill.namespace !== namespace || skill.visibility !== visibility) {
      await prisma.skill.update({
        where: { id: skill.id },
        data: { namespace, visibility },
      })
      skillsUpdated++
    }
  }

  console.log(`> Backfill complete: users updated=${usersUpdated}, skills updated=${skillsUpdated}`)
}

main()
  .catch((error) => {
    console.error("> Backfill failed:", error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
