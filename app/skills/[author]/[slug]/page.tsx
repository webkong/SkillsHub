import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { notFound } from "next/navigation"
import { SkillDetailClient } from "./skill-detail-client"
import { getSkillContent } from "@/lib/scraper/skill-content"

export const dynamic = "force-dynamic"

interface Props {
  params: Promise<{ author: string; slug: string }>
}

export async function generateMetadata({ params }: Props) {
  const { author, slug } = await params
  const namespace = author.replace(/^@/, "").toLowerCase()
  const session = await auth()
  const userSkill = await prisma.skill.findUnique({
    where: { namespace_slug: { namespace, slug } },
    select: { name: true, description: true, visibility: true, authorId: true },
  })
  if (userSkill) {
    if (userSkill.visibility !== "PUBLIC" && userSkill.authorId !== session?.user?.id) {
      return { title: "Skill 未找到 - SkillsHub" }
    }
    return { title: `${userSkill.name} - SkillsHub`, description: userSkill.description }
  }

  const skill = await prisma.scrapedSkill.findFirst({
    where: { slug, author: { contains: author, mode: "insensitive" } },
    select: { name: true, description: true, descriptionZh: true },
  })
  if (!skill) return { title: "Skill 未找到 - SkillsHub" }
  return {
    title: `${skill.name} - SkillsHub`,
    description: skill.descriptionZh || skill.description,
  }
}

export default async function SkillDetailPage({ params }: Props) {
  const { author, slug } = await params
  const namespace = author.replace(/^@/, "").toLowerCase()
  const session = await auth()

  const userSkill = await prisma.skill.findUnique({
    where: { namespace_slug: { namespace, slug } },
    include: {
      category: { select: { name: true, slug: true } },
      versions: { where: { isActive: true }, orderBy: { createdAt: "desc" }, take: 1, select: { version: true } },
    },
  })

  if (userSkill) {
    const canView = userSkill.visibility === "PUBLIC" || userSkill.authorId === session?.user?.id
    if (!canView) notFound()

    return (
      <SkillDetailClient
        skill={{
          id: userSkill.id,
          name: userSkill.name,
          slug: userSkill.slug,
          description: userSkill.description,
          descriptionZh: null,
          githubUrl: null,
          version: userSkill.versions[0]?.version ?? null,
          author: `@${userSkill.namespace}`,
          stars: 0,
          downloads: userSkill.downloads,
          ratingAvg: userSkill.ratingAvg,
          githubStars: null,
          githubForks: null,
          githubTopics: [],
          githubDescription: null,
          isFeatured: false,
          isHot: false,
          category: userSkill.category,
          createdAt: userSkill.createdAt,
          updatedAt: userSkill.updatedAt,
        }}
        skillMdContent={userSkill.content}
        fileTree={null}
        appBaseUrl={process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || ""}
        cliInstallCommand={process.env.NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND || ""}
        cliBinary={process.env.NEXT_PUBLIC_SKILLSHUB_CLI_BINARY || "sklhub"}
      />
    )
  }

  let skill = await prisma.scrapedSkill.findFirst({
    where: { slug, author: { contains: author, mode: "insensitive" } },
    include: { category: { select: { name: true, slug: true } } },
  })

  if (!skill) {
    skill = await prisma.scrapedSkill.findUnique({
      where: { slug },
      include: { category: { select: { name: true, slug: true } } },
    })
  }

  if (!skill) notFound()

  // 按需获取 SKILL.md 和目录结构（有缓存）
  const content = await getSkillContent(skill.id, skill.githubUrl)

  return (
    <SkillDetailClient
      skill={skill}
      skillMdContent={content.skillMdContent}
      fileTree={content.fileTree}
      appBaseUrl={process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || ""}
      cliInstallCommand={process.env.NEXT_PUBLIC_SKILLSHUB_CLI_INSTALL_COMMAND || ""}
      cliBinary={process.env.NEXT_PUBLIC_SKILLSHUB_CLI_BINARY || "sklhub"}
    />
  )
}
