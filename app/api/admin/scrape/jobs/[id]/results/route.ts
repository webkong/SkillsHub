import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * GET /api/admin/scrape/jobs/[id]/results - 获取爬取结果
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const page = parseInt(url.searchParams.get("page") || "1", 10);
  const pageSize = parseInt(url.searchParams.get("pageSize") || "50", 10);

  const [results, total] = await Promise.all([
    prisma.rawSkillData.findMany({
      where: { jobId: params.id },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        source: true,
        sourceUrl: true,
        githubUrl: true,
        status: true,
        skillId: true,
        errorReason: true,
        createdAt: true,
        rawData: true,
      },
    }),
    prisma.rawSkillData.count({ where: { jobId: params.id } }),
  ]);

  return NextResponse.json({ results, total, page, pageSize });
}
