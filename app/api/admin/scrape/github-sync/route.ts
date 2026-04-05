import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { syncGitHubInfo } from "@/lib/scraper/github-sync";

/**
 * POST /api/admin/scrape/github-sync - 触发 GitHub 信息同步
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const limit = typeof body.limit === "number" ? body.limit : 500;

  // 异步执行，不阻塞响应
  syncGitHubInfo({ limit }).then((result) => {
    console.log(`[github-sync] 完成: synced=${result.synced}, skipped=${result.skipped}, failed=${result.failed}`);
  }).catch((err) => {
    console.error("[github-sync] 失败:", err);
  });

  return NextResponse.json({ message: `开始同步，限制 ${limit} 条` }, { status: 202 });
}

/**
 * GET /api/admin/scrape/github-sync - 查看同步进度
 */
export async function GET() {
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { prisma } = await import("@/lib/db");

  const [synced, total] = await Promise.all([
    prisma.scrapedSkill.count({ where: { githubSyncedAt: { not: null } } }),
    prisma.scrapedSkill.count({ where: { githubUrl: { not: null } } }),
  ]);

  return NextResponse.json({ synced, total, remaining: total - synced });
}
