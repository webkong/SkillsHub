import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getJobStatus } from "@/lib/scraper/engine";
import { getProgress, isAlive } from "@/lib/scraper/queue";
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

  const progress = await getProgress(params.id);
  const alive = await isAlive(params.id);

  // 如果数据库显示非运行但心跳还在，说明后台还在跑
  const effectiveStatus =
    alive && (job.status === "FAILED" || job.status === "COMPLETED")
      ? "RUNNING"
      : job.status;

  return NextResponse.json({
    ...job,
    status: effectiveStatus,
    sources: job.sources.map((s) => PRISMA_SOURCE_MAP[s]),
    realtime: progress,
    alive,
  });
}
