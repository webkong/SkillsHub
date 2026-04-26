import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { redis } from "@/lib/redis";

const CACHE_TTL = 300; // 5 分钟

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();

  if (!q) {
    return NextResponse.json({ suggestions: [] });
  }

  const cacheKey = `suggestions:v2-public:${q.toLowerCase()}`;

  // 尝试读取缓存
  try {
    const cached = await redis.get(cacheKey);
    if (cached) return NextResponse.json({ suggestions: JSON.parse(cached) });
  } catch {
    // Redis 不可用时继续
  }

  try {
    const skills = await prisma.skill.findMany({
      where: {
        isPublished: true,
        visibility: "PUBLIC",
        name: { contains: q, mode: "insensitive" },
      },
      select: { id: true, name: true, slug: true, namespace: true },
      orderBy: { downloads: "desc" },
      take: 8,
    });

    const suggestions = skills.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      namespace: s.namespace,
    }));

    // 写入缓存
    try {
      await redis.set(cacheKey, JSON.stringify(suggestions), "EX", CACHE_TTL);
    } catch {
      // Redis 不可用时忽略
    }

    return NextResponse.json({ suggestions });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
