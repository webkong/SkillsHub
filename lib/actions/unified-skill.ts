"use server";

import { prisma } from "@/lib/db";
import type { ScrapeSource as PrismaScrapeSource } from "@prisma/client";

export interface UnifiedSkill {
  id: string;
  name: string;
  slug: string;
  description: string;
  githubUrl: string | null;
  categoryId: string | null;
  categoryName: string | null;
  stars: number;
  downloads: number;
  ratingAvg: number;
  source: "user" | string;
  author: string | null;
  version: string | null;
  isComplete: boolean;
  createdAt: Date;
}

interface QueryParams {
  search?: string;
  categoryId?: string;
  page: number;
  pageSize: number;
  sortBy?: "downloads" | "ratingAvg" | "createdAt" | "stars";
}

/**
 * 统一查询：合并 Skill 表和 ScrapedSkill 表
 * 冷启动阶段 Skill 表为空时，全部数据来自 ScrapedSkill
 * 同名冲突时优先展示用户发布版本
 */
export async function queryUnifiedSkills(
  params: QueryParams
): Promise<{ items: UnifiedSkill[]; total: number }> {
  const { search, categoryId, page, pageSize, sortBy = "downloads" } = params;

  // 1. 查询用户发布的 Skill
  const userWhere: Record<string, unknown> = { isPublished: true, visibility: "PUBLIC" };
  if (search) {
    userWhere.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }
  if (categoryId) userWhere.categoryId = categoryId;

  const userSkills = await prisma.skill.findMany({
    where: userWhere,
    include: { category: { select: { name: true } }, author: { select: { name: true } } },
  });

  // 收集用户 skill 的名称用于去重
  const userNames = new Set(userSkills.map((s) => s.name.toLowerCase()));

  // 2. 查询爬取的 ScrapedSkill（排除与用户 skill 同名的）
  const scrapedWhere: Record<string, unknown> = { isPublished: true };
  if (search) {
    scrapedWhere.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }
  if (categoryId) scrapedWhere.categoryId = categoryId;

  const scrapedSkills = await prisma.scrapedSkill.findMany({
    where: scrapedWhere,
    include: { category: { select: { name: true } } },
  });

  // 3. 合并并去重
  const unified: UnifiedSkill[] = [];

  for (const s of userSkills) {
    unified.push({
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      githubUrl: null,
      categoryId: s.categoryId,
      categoryName: s.category?.name || null,
      stars: 0,
      downloads: s.downloads,
      ratingAvg: s.ratingAvg,
      source: "user",
      author: `@${s.namespace}`,
      version: null,
      isComplete: true,
      createdAt: s.createdAt,
    });
  }

  for (const s of scrapedSkills) {
    // 同名冲突：跳过爬取版本
    if (userNames.has(s.name.toLowerCase())) continue;

    unified.push({
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      githubUrl: s.githubUrl,
      categoryId: s.categoryId,
      categoryName: s.category?.name || null,
      stars: s.stars,
      downloads: s.downloads,
      ratingAvg: s.ratingAvg,
      source: s.source,
      author: s.author,
      version: s.version,
      isComplete: s.isComplete,
      createdAt: s.createdAt,
    });
  }

  // 4. 排序
  unified.sort((a, b) => {
    switch (sortBy) {
      case "downloads":
        return b.downloads - a.downloads;
      case "ratingAvg":
        return b.ratingAvg - a.ratingAvg;
      case "stars":
        return b.stars - a.stars;
      case "createdAt":
        return b.createdAt.getTime() - a.createdAt.getTime();
      default:
        return b.downloads - a.downloads;
    }
  });

  // 5. 分页
  const total = unified.length;
  const start = (page - 1) * pageSize;
  const items = unified.slice(start, start + pageSize);

  return { items, total };
}
