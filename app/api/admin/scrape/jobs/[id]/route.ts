import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getJobStatus } from "@/lib/scraper/engine";
import { getProgress } from "@/lib/scraper/queue";
import { PRISMA_SOURCE_MAP } from "@/lib/scraper/types";

/**
 * GET /api/admin/scrape/jobs/[id] - 获取单个任务详情
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const job = await getJobStatus(params.id);
  if (!job) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  // 如果任务正在运行，从 Redis 获取实时进度
  const progress = await getProgress(params.id);

  return NextResponse.json({
    ...job,
    sources: job.sources.map((s) => PRISMA_SOURCE_MAP[s]),
    realtime: progress,
  });
}
