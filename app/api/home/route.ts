import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [categories, featuredSkills, hotSkills] = await Promise.all([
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
          category: { select: { name: true } },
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
          category: { select: { name: true } },
        },
      }),
    ]);

    return NextResponse.json({
      categories: categories.map((c) => ({
        ...c,
        skillCount: c._count.scrapedSkills,
      })),
      featuredSkills,
      hotSkills,
    });
  } catch (err) {
    console.error("[api/home] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
