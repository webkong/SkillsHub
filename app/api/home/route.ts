import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [categories, featuredSkills, hotSkills, publicUserSkills] = await Promise.all([
      // 分类：使用腾讯 SkillHub 的 7 个主分类
      prisma.category.findMany({
        where: {
          slug: {
            in: [
              "data-ai",
              "development",
              "tools",
              "data-analysis",
              "content-media",
              "testing-security",
              "business",
            ],
          },
        },
        select: {
          id: true,
          name: true,
          slug: true,
          icon: true,
          _count: { select: { scrapedSkills: true } },
        },
        orderBy: { scrapedSkills: { _count: "desc" } },
      }),

      // 精选
      prisma.scrapedSkill.findMany({
        where: { isFeatured: true, isPublished: true },
        orderBy: { downloads: "desc" },
        take: 6,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          descriptionZh: true,
          author: true,
          version: true,
          downloads: true,
          stars: true,
          ratingAvg: true,
          githubStars: true,
          githubUrl: true,
          category: { select: { name: true, slug: true } },
        },
      }),

      // 热门
      prisma.scrapedSkill.findMany({
        where: { isHot: true, isPublished: true },
        orderBy: { downloads: "desc" },
        take: 12,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          descriptionZh: true,
          author: true,
          version: true,
          downloads: true,
          stars: true,
          ratingAvg: true,
          githubStars: true,
          githubUrl: true,
          category: { select: { name: true, slug: true } },
        },
      }),

      prisma.skill.findMany({
        where: { isPublished: true, visibility: "PUBLIC" },
        orderBy: { downloads: "desc" },
        take: 6,
        select: {
          id: true,
          name: true,
          slug: true,
          namespace: true,
          description: true,
          downloads: true,
          ratingAvg: true,
          versions: { where: { isActive: true }, select: { version: true }, take: 1 },
          category: { select: { name: true, slug: true } },
        },
      }),
    ]);

    return NextResponse.json({
      categories: categories.map((c) => ({
        ...c,
        skillCount: c._count.scrapedSkills,
      })),
      featuredSkills: featuredSkills.map((skill) => ({ ...skill, author: "@default" })),
      hotSkills: [
        ...publicUserSkills.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          description: s.description,
          descriptionZh: null,
          author: `@${s.namespace}`,
          version: s.versions[0]?.version ?? null,
          downloads: s.downloads,
          stars: 0,
          ratingAvg: s.ratingAvg,
          githubStars: null,
          githubUrl: null,
          category: s.category,
        })),
        ...hotSkills.map((skill) => ({ ...skill, author: "@default" })),
      ].slice(0, 12),
    });
  } catch (err) {
    console.error("[api/home] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
