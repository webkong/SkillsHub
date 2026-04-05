import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { enqueue, getProgress, isAlive } from "@/lib/scraper/queue";
import { run, listJobs } from "@/lib/scraper/engine";
import { PRISMA_SOURCE_MAP } from "@/lib/scraper/types";
import type { ScrapeSource, ScrapeMode } from "@/lib/scraper/types";
import type { ScrapeSource as PrismaScrapeSource } from "@prisma/client";

const VALID_SOURCES: ScrapeSource[] = ["skillsmp", "clawhub", "tencent", "skillhub_club"];

/**
 * POST /api/admin/scrape/jobs - 创建爬取任务
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const sources: ScrapeSource[] = (body.sources || []).filter(
    (s: string) => VALID_SOURCES.includes(s as ScrapeSource)
  );

  if (sources.length === 0) {
    return NextResponse.json(
      { error: "至少选择一个数据源" },
      { status: 400 }
    );
  }

  const jobId = await enqueue(sources);

  const mode: ScrapeMode = body.mode === "incremental" ? "incremental" : "full";

  // 异步启动爬取（不阻塞响应）
  run(jobId, sources, mode).catch((err) => {
    console.error(`[scraper] 任务 ${jobId} 执行失败:`, err);
  });

  return NextResponse.json({ jobId }, { status: 201 });
}

/**
 * GET /api/admin/scrape/jobs - 获取任务列表
 */
export async function GET() {
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const jobs = await listJobs();

  const result = await Promise.all(
    jobs.map(async (job: { id: string; status: string; sources: PrismaScrapeSource[]; [key: string]: unknown }) => {
      const alive = await isAlive(job.id);
      const progress = await getProgress(job.id);
      // 心跳还在但数据库状态不是 RUNNING → 后台还在跑
      const effectiveStatus =
        alive && job.status !== "RUNNING" && job.status !== "PENDING"
          ? "RUNNING"
          : job.status;
      return {
        ...job,
        status: effectiveStatus,
        sources: job.sources.map((s: PrismaScrapeSource) => PRISMA_SOURCE_MAP[s]),
        // 如果 Redis 有实时进度，用 Redis 的
        ...(progress && progress.status === "running"
          ? {
              processedCount: progress.processedCount,
              totalCount: progress.totalCount,
              insertedCount: progress.insertedCount,
              skippedCount: progress.skippedCount,
            }
          : {}),
      };
    })
  );

  return NextResponse.json(result);
}
