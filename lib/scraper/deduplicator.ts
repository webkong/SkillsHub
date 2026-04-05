import { prisma } from "@/lib/db";
import type { NormalizedSkill, DedupeResult } from "./types";
import { SCRAPE_SOURCE_MAP } from "./types";

/**
 * 计算字段填充率（非 null 字段数量）
 */
function fieldCompleteness(skill: NormalizedSkill): number {
  let count = 0;
  if (skill.name) count++;
  if (skill.description) count++;
  if (skill.githubUrl) count++;
  if (skill.version) count++;
  if (skill.author) count++;
  if (skill.categorySlug) count++;
  if (skill.stars > 0) count++;
  if (skill.downloads > 0) count++;
  return count;
}

/**
 * 去重检查：在 ScrapedSkill 表内去重，不与 Skill 表交互
 */
export async function deduplicate(
  skill: NormalizedSkill
): Promise<DedupeResult> {
  // 基于 slug 精确匹配
  const existing = await prisma.scrapedSkill.findUnique({
    where: { slug: skill.slug },
  });

  if (!existing) {
    return { action: "insert" };
  }

  // 已存在同名记录，比较信息完整度
  const existingCompleteness = [
    existing.name,
    existing.description,
    existing.githubUrl,
    existing.version,
    existing.author,
    existing.categoryId,
    existing.stars > 0 ? "y" : null,
    existing.downloads > 0 ? "y" : null,
  ].filter(Boolean).length;

  const newCompleteness = fieldCompleteness(skill);

  if (newCompleteness > existingCompleteness) {
    return { action: "merge", reason: `新数据更完整 (${newCompleteness} > ${existingCompleteness})` };
  }

  return {
    action: "skip",
    reason: `已存在同名记录 slug=${skill.slug}，现有数据完整度 ${existingCompleteness} >= 新数据 ${newCompleteness}`,
  };
}

/**
 * 执行去重后的写入操作
 */
export async function applyDedupeResult(
  skill: NormalizedSkill,
  result: DedupeResult,
  categoryId: string,
  rawDataId?: string
): Promise<string | null> {
  const prismaSource = SCRAPE_SOURCE_MAP[skill.source];

  if (result.action === "insert") {
    const created = await prisma.scrapedSkill.create({
      data: {
        name: skill.name,
        slug: skill.slug,
        description: skill.description,
        githubUrl: skill.githubUrl,
        version: skill.version,
        author: skill.author,
        categoryId,
        stars: skill.stars,
        downloads: skill.downloads,
        ratingAvg: skill.ratingAvg,
        source: prismaSource,
        isPublished: true,
        isComplete: skill.isComplete,
        rawDataId,
      },
    });
    return created.id;
  }

  if (result.action === "merge") {
    const updated = await prisma.scrapedSkill.update({
      where: { slug: skill.slug },
      data: {
        description: skill.description,
        githubUrl: skill.githubUrl,
        version: skill.version,
        author: skill.author,
        categoryId,
        stars: skill.stars,
        downloads: skill.downloads,
        ratingAvg: skill.ratingAvg,
        source: prismaSource,
        isComplete: skill.isComplete,
        rawDataId,
      },
    });
    return updated.id;
  }

  // skip
  return null;
}
