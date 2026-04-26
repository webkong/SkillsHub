"use server"

import { prisma } from "@/lib/db"
import { searchSkills } from "@/lib/search"

// ─── AI 推荐模块 ──────────────────────────────────────

export interface RecommendedSkill {
  id: string
  name: string
  slug: string
  description: string
  downloads: number
  ratingAvg: number
  ratingCount: number
  reason: string // 推荐理由
  supportedAgents: string[]
}

export interface SkillRelationship {
  fromSkillId: string
  toSkillId: string
  description: string // 协作关系说明
}

export interface RecommendResponse {
  skills: RecommendedSkill[]
  relationships: SkillRelationship[]
}

/**
 * 基于自然语言描述推荐 Skills
 * 流程：语义搜索匹配 → 生成推荐理由 → 分析协作关系
 */
export async function recommendSkills(description: string): Promise<RecommendResponse> {
  if (!description?.trim()) {
    return { skills: [], relationships: [] }
  }

  // 1. 语义搜索匹配相关 Skills
  const searchResult = await searchSkills(description.trim(), 1, 10)

  if (searchResult.results.length === 0) {
    return { skills: [], relationships: [] }
  }

  // 2. 获取完整 Skill 信息
  const skillIds = searchResult.results.map((r) => r.id)
  const skills = await prisma.skill.findMany({
    where: { id: { in: skillIds }, isPublished: true, visibility: "PUBLIC" },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      downloads: true,
      ratingAvg: true,
      ratingCount: true,
      supportedAgents: true,
      category: { select: { name: true } },
    },
  })

  // 3. 生成推荐理由（基于描述与 Skill 的匹配度）
  const recommended: RecommendedSkill[] = skills.map((skill) => ({
    id: skill.id,
    name: skill.name,
    slug: skill.slug,
    description: skill.description,
    downloads: skill.downloads,
    ratingAvg: skill.ratingAvg,
    ratingCount: skill.ratingCount,
    supportedAgents: skill.supportedAgents,
    reason: generateReason(description, skill.name, skill.description, skill.category.name),
  }))

  // 4. 分析 Skills 之间的协作关系
  const relationships = generateRelationships(recommended)

  return { skills: recommended, relationships }
}

/**
 * 生成推荐理由
 */
function generateReason(
  query: string,
  skillName: string,
  skillDesc: string,
  categoryName: string
): string {
  const queryLower = query.toLowerCase()
  const descLower = skillDesc.toLowerCase()
  const nameLower = skillName.toLowerCase()

  // 英文按空格分词，中文按字符逐一匹配
  const queryWords = queryLower.split(/\s+/).filter((w) => w.length > 1)
  const matchedWords = queryWords.filter(
    (w) => descLower.includes(w) || nameLower.includes(w)
  )

  // 中文字符直接子串匹配
  const chineseChars = query.match(/[\u4e00-\u9fff]{2,}/g) || []
  const matchedChinese = chineseChars.filter(
    (w) => descLower.includes(w) || nameLower.includes(w)
  )

  const allMatched = [...matchedWords, ...matchedChinese]

  if (allMatched.length > 0) {
    return `与您的需求"${query}"高度相关，属于${categoryName}分类，匹配关键词：${allMatched.join("、")}`
  }

  if (descLower.includes(queryLower) || nameLower.includes(queryLower)) {
    return `与您的需求"${query}"直接匹配，属于${categoryName}分类`
  }

  return `属于${categoryName}分类，可能与您的需求"${query}"相关`
}

/**
 * 分析 Skills 之间的协作关系
 */
function generateRelationships(skills: RecommendedSkill[]): SkillRelationship[] {
  if (skills.length < 2) return []

  const relationships: SkillRelationship[] = []

  for (let i = 0; i < skills.length - 1 && relationships.length < 5; i++) {
    for (let j = i + 1; j < skills.length && relationships.length < 5; j++) {
      const a = skills[i]
      const b = skills[j]

      // 检查是否有共同支持的 Agent
      const commonAgents = a.supportedAgents.filter((agent) =>
        b.supportedAgents.includes(agent)
      )

      if (commonAgents.length > 0) {
        relationships.push({
          fromSkillId: a.id,
          toSkillId: b.id,
          description: `${a.name} 和 ${b.name} 均支持 ${commonAgents.join("、")}，可在同一 Agent 中协同使用`,
        })
      }
    }
  }

  return relationships
}
