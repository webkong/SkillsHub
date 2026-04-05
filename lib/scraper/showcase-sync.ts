import { prisma } from "@/lib/db";

const SHOWCASE_APIS: Record<string, string> = {
  featured: "https://api.skillhub.tencent.com/api/v1/showcase/featured",
  hot: "https://api.skillhub.tencent.com/api/v1/showcase/hot",
};

interface ShowcaseSkill {
  slug: string;
  name: string;
  category: string;
  description: string;
  description_zh: string;
  downloads: number;
  installs: number;
  stars: number;
  score: number;
  version: string;
  ownerName: string;
  homepage: string;
}

interface ShowcaseResponse {
  section: string;
  skills: ShowcaseSkill[];
  total: number;
}

// 腾讯分类 → 本地分类 slug
const CAT_MAP: Record<string, string> = {
  "ai-intelligence": "data-ai",
  "developer-tools": "development",
  "productivity": "tools",
  "data-analysis": "data-analysis",
  "content-creation": "content-media",
  "security-compliance": "testing-security",
  "communication-collaboration": "business",
};

/**
 * 确保 skill 存在，不存在则从腾讯数据创建
 */
async function ensureSkillExists(skill: ShowcaseSkill): Promise<void> {
  const existing = await prisma.scrapedSkill.findUnique({
    where: { slug: skill.slug },
  });
  if (existing) return;

  // 查找分类
  const catSlug = CAT_MAP[skill.category] || "uncategorized";
  const cat = await prisma.category.findUnique({ where: { slug: catSlug } });

  await prisma.scrapedSkill.create({
    data: {
      name: skill.name,
      slug: skill.slug,
      description: skill.description || "",
      descriptionZh: skill.description_zh || null,
      author: skill.ownerName ? `@${skill.ownerName}` : null,
      version: skill.version || null,
      stars: skill.stars || 0,
      downloads: skill.downloads || 0,
      categoryId: cat?.id || undefined,
      source: "TENCENT",
      sources: ["TENCENT"],
      isPublished: true,
      isComplete: false,
      tencentSyncedAt: new Date(),
    },
  });
}

export async function syncShowcases(): Promise<{
  featured: number;
  hot: number;
  created: number;
}> {
  // 清除旧标记
  await prisma.scrapedSkill.updateMany({
    where: { isFeatured: true },
    data: { isFeatured: false },
  });
  await prisma.scrapedSkill.updateMany({
    where: { isHot: true },
    data: { isHot: false },
  });
  // 清空 showcases 数组
  await prisma.scrapedSkill.updateMany({
    where: { NOT: { showcases: { isEmpty: true } } },
    data: { showcases: [] },
  });

  let featuredCount = 0;
  let hotCount = 0;
  let created = 0;

  for (const [type, url] of Object.entries(SHOWCASE_APIS)) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
      });
      if (!res.ok) continue;

      const data: ShowcaseResponse = await res.json();

      // 确保所有 skill 都存在
      for (const skill of data.skills) {
        const before = await prisma.scrapedSkill.findUnique({ where: { slug: skill.slug } });
        if (!before) {
          await ensureSkillExists(skill);
          created++;
        }
      }

      const slugs = data.skills.map((s) => s.slug).filter(Boolean);

      if (type === "featured") {
        const result = await prisma.scrapedSkill.updateMany({
          where: { slug: { in: slugs } },
          data: { isFeatured: true },
        });
        featuredCount = result.count;
      }

      if (type === "hot") {
        const result = await prisma.scrapedSkill.updateMany({
          where: { slug: { in: slugs } },
          data: { isHot: true },
        });
        hotCount = result.count;
      }
    } catch (err) {
      console.error(`[showcase-sync] ${type} 同步失败:`, err);
    }
  }

  return { featured: featuredCount, hot: hotCount, created };
}
