const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
(async () => {
  // 总量
  const total = await p.scrapedSkill.count();

  // 按 source 统计
  const bySource = await p.scrapedSkill.groupBy({ by: ["source"], _count: true, orderBy: { _count: { source: "desc" } } });

  // githubUrl 覆盖情况
  const withUrl = await p.scrapedSkill.count({ where: { githubUrl: { not: null } } });
  const noUrl = await p.scrapedSkill.count({ where: { OR: [{ githubUrl: null }, { githubUrl: "" }] } });

  // 按 source 分别统计无 githubUrl 的
  const noUrlBySource = await p.$queryRaw`
    SELECT source, COUNT(*)::int as count
    FROM "ScrapedSkill"
    WHERE "githubUrl" IS NULL OR "githubUrl" = ''
    GROUP BY source
    ORDER BY count DESC
  `;

  // 分类覆盖
  const withCat = await p.scrapedSkill.count({ where: { categoryId: { not: null } } });
  const noCat = await p.scrapedSkill.count({ where: { categoryId: null } });

  // 未分类中排除 uncategorized
  const uncatId = await p.category.findUnique({ where: { slug: "uncategorized" }, select: { id: true } });
  const realNoCat = uncatId ? await p.scrapedSkill.count({ where: { OR: [{ categoryId: null }, { categoryId: uncatId.id }] } }) : noCat;

  console.log("=== ScrapedSkill Overview ===");
  console.log("Total:", total);
  console.log("With githubUrl:", withUrl);
  console.log("Without githubUrl:", noUrl);
  console.log("With category:", withCat);
  console.log("Without real category:", realNoCat);
  console.log();
  console.log("=== By Source ===");
  for (const s of bySource) console.log(" ", s.source, ":", s._count);
  console.log();
  console.log("=== No githubUrl by Source ===");
  for (const s of noUrlBySource) console.log(" ", s.source, ":", s.count);
})().finally(() => p.$disconnect());
