import { prisma } from "@/lib/db";
import * as queue from "./queue";

/**
 * 字段优先级配置
 * 数字越小优先级越高
 */
const FIELD_PRIORITY: Record<string, Record<string, number>> = {
  description:    { CLAWHUB: 1, TENCENT: 2, SKILLSMP: 3 },
  descriptionZh:  { TENCENT: 1 },
  category:       { TENCENT: 1, SKILLSMP: 2 },
  stars:          { CLAWHUB: 1, TENCENT: 2 },
  downloads:      { CLAWHUB: 1, TENCENT: 2 },
  version:        { CLAWHUB: 1, TENCENT: 2 },
  author:         { CLAWHUB: 1, TENCENT: 2 },
};

interface TencentRawData {
  name?: string;
  description?: string;
  tags?: string[];
  category?: string;
  stars?: number;
  downloads?: number;
  version?: string;
  author?: string;
  sourceUrl?: string;
}

/**
 * 从腾讯 RawSkillData 合并数据到 ScrapedSkill
 * 按 slug 匹配（腾讯 slug 和 ClawHub 一致）
 */
export async function mergeTencentData(jobId?: string): Promise<{
  matched: number;
  updated: number;
  skipped: number;
}> {
  // 查询所有腾讯来源的原始数据
  const rawDataList = await prisma.rawSkillData.findMany({
    where: { source: "TENCENT" },
    select: { id: true, rawData: true },
  });

  let matched = 0;
  let updated = 0;
  let skipped = 0;

  for (let i = 0; i < rawDataList.length; i++) {
    const raw = rawDataList[i];
    const data = raw.rawData as unknown as TencentRawData;
    if (!data.name) { skipped++; continue; }

    // 从 name 生成 slug 匹配
    const slug = data.name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/[\s]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "");

    if (!slug) { skipped++; continue; }

    const existing = await prisma.scrapedSkill.findUnique({
      where: { slug },
      select: {
        id: true,
        descriptionZh: true,
        categoryId: true,
        sources: true,
        tencentSyncedAt: true,
      },
    });

    if (!existing) { skipped++; continue; }
    matched++;

    // 提取中文描述和分类
    const zhDesc = data.tags?.find((t) => t.startsWith("zh:"))?.slice(3) || null;
    const catSlug = data.tags?.find((t) => t.startsWith("cat:"))?.slice(4) || data.category || null;

    const updateData: Record<string, unknown> = {};

    // 中文描述：腾讯独有
    if (zhDesc && !existing.descriptionZh) {
      updateData.descriptionZh = zhDesc;
    }

    // 分类：腾讯优先
    if (catSlug) {
      const mappedCatSlug = mapTencentCategory(catSlug);
      const cat = await prisma.category.findUnique({ where: { slug: mappedCatSlug } });
      if (cat) {
        // 只在当前是"未分类"时更新
        if (!existing.categoryId) {
          updateData.categoryId = cat.id;
        } else {
          const currentCat = await prisma.category.findUnique({
            where: { id: existing.categoryId },
            select: { slug: true },
          });
          if (currentCat?.slug === "uncategorized") {
            updateData.categoryId = cat.id;
          }
        }
      }
    }

    // 更新 sources 数组
    if (!existing.sources.includes("TENCENT")) {
      updateData.sources = [...existing.sources, "TENCENT"];
    }

    updateData.tencentSyncedAt = new Date();

    if (Object.keys(updateData).length > 1) { // 至少有 tencentSyncedAt + 其他字段
      await prisma.scrapedSkill.update({
        where: { slug },
        data: updateData,
      });
      updated++;
    } else {
      await prisma.scrapedSkill.update({
        where: { slug },
        data: { tencentSyncedAt: new Date() },
      });
    }

    // 更新进度
    if (jobId && (i + 1) % 100 === 0) {
      await queue.updateProgress(jobId, {
        status: "running",
        processedCount: i + 1,
        totalCount: rawDataList.length,
        insertedCount: updated,
        skippedCount: skipped,
      });
    }
  }

  return { matched, updated, skipped };
}

/**
 * 腾讯分类 slug → 本地分类 slug 映射
 */
function mapTencentCategory(tencentCat: string): string {
  const map: Record<string, string> = {
    "ai-intelligence": "data-ai",
    "developer-tools": "development",
    "productivity": "tools",
    "data-analysis": "data-analysis",
    "content-creation": "content-media",
    "security-compliance": "testing-security",
    "communication-collaboration": "business",
  };
  return map[tencentCat] || "uncategorized";
}
