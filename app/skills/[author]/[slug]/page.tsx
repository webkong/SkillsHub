import { prisma } from "@/lib/db"
import { notFound } from "next/navigation"
import { SkillDetailClient } from "./skill-detail-client"
import { getSkillContent } from "@/lib/scraper/skill-content"

export const dynamic = "force-dynamic"

interface Props {
  params: Promise<{ author: string; slug: string }>
}

export async function generateMetadata({ params }: Props) {
  const { author, slug } = await params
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
