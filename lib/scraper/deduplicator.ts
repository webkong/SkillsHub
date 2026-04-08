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

  // 新数据更完整时 merge
  if (newCompleteness > existingCompleteness) {
    return { action: "merge", reason: `新数据更完整 (${newCompleteness} > ${existingCompleteness})` };
  }

  // 完整度相同但有可更新字段时也 merge（如版本号、下载量变化）
  if (newCompleteness === existingCompleteness) {
    return { action: "merge", reason: "完整度相同，尝试更新动态字段" };
  }

  // 已有记录缺少分类而新数据有分类时，也 merge（补充分类信息）
  if (skill.categorySlug && existing.categoryId) {
    const existingCategory = await prisma.category.findUnique({
      where: { id: existing.categoryId },
      select: { slug: true },
    });
    if (!existingCategory || existingCategory.slug === "uncategorized") {
      return { action: "merge", reason: `补充分类信息: ${skill.categorySlug}` };
    }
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
        authorAvatar: skill.authorAvatar,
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
    // 只更新有值的字段，不用空值覆盖已有数据
    const existing = await prisma.scrapedSkill.findUnique({
      where: { slug: skill.slug },
    });
    if (!existing) return null;

    const data: Record<string, unknown> = {};
    if (skill.description && skill.description.length > (existing.description?.length || 0)) {
      data.description = skill.description;
    }
    if (skill.githubUrl && !existing.githubUrl) data.githubUrl = skill.githubUrl;
    // githubUrl：如果新值来自同源且不同于旧值，也更新（修正错误 URL）
    if (skill.githubUrl && existing.githubUrl && skill.githubUrl !== existing.githubUrl
        && existing.source === prismaSource) {
      data.githubUrl = skill.githubUrl;
    }
    // 版本更新：新版本号不同于旧版本号时更新
    if (skill.version && skill.version !== existing.version) data.version = skill.version;
    if (skill.author && !existing.author) data.author = skill.author;
    if (skill.authorAvatar && !existing.authorAvatar) data.authorAvatar = skill.authorAvatar;
    if (categoryId) {
      const existingCat = existing.categoryId
        ? await prisma.category.findUnique({ where: { id: existing.categoryId }, select: { slug: true } })
        : null;
      if (!existingCat || existingCat.slug === "uncategorized") {
        data.categoryId = categoryId;
      }
    }
    // 同源：直接用最新值覆盖；跨源：取大值
    if (existing.source === prismaSource) {
      if (skill.stars !== existing.stars) data.stars = skill.stars;
      if (skill.downloads !== existing.downloads) data.downloads = skill.downloads;
      if (skill.ratingAvg !== existing.ratingAvg) data.ratingAvg = skill.ratingAvg;
    } else {
      if (skill.stars > existing.stars) data.stars = skill.stars;
      if (skill.downloads > existing.downloads) data.downloads = skill.downloads;
      if (skill.ratingAvg > existing.ratingAvg) data.ratingAvg = skill.ratingAvg;
    }
    if (skill.isComplete && !existing.isComplete) data.isComplete = true;
    if (rawDataId) data.rawDataId = rawDataId;

    // 始终执行 update，确保 updatedAt 刷新
    const updated = await prisma.scrapedSkill.update({
      where: { slug: skill.slug },
      data,
    });
    return updated.id;
  }

  // skip
  return null;
}
