import { redis } from "@/lib/redis";
import { prisma } from "@/lib/db";
import type { ScrapeSource, ScrapeJobProgress } from "./types";
import { SCRAPE_SOURCE_MAP } from "./types";

const QUEUE_KEY = "scrape:queue";
const RUNNING_KEY = "scrape:running";

function jobKey(jobId: string) {
  return `scrape:job:${jobId}`;
}

function checkpointKey(jobId: string) {
  return `scrape:checkpoint:${jobId}`;
}

/**
 * 入队：创建 ScrapeJob 并加入 Redis 队列
 */
export async function enqueue(sources: ScrapeSource[]): Promise<string> {
  const prismaSources = sources.map((s) => SCRAPE_SOURCE_MAP[s]);

  const job = await prisma.scrapeJob.create({
    data: { sources: prismaSources },
  });

  // 初始化 Redis 中的任务状态
  await redis.hset(jobKey(job.id), {
    status: "pending",
    processedCount: "0",
    totalCount: "0",
    insertedCount: "0",
    skippedCount: "0",
    mergedCount: "0",
  });

  await redis.rpush(QUEUE_KEY, job.id);
  return job.id;
}

/**
 * 出队：取出下一个待执行任务（如果没有正在运行的任务）
 */
export async function dequeue(): Promise<string | null> {
  const running = await redis.get(RUNNING_KEY);
  if (running) return null;

  const jobId = await redis.lpop(QUEUE_KEY);
  if (!jobId) return null;

  await redis.set(RUNNING_KEY, jobId);
  return jobId;
}

/**
 * 检查是否有正在运行的任务
 */
export async function isRunning(): Promise<boolean> {
  const running = await redis.get(RUNNING_KEY);
  return !!running;
}

/**
 * 更新任务进度
 */
export async function updateProgress(
  jobId: string,
  progress: Partial<ScrapeJobProgress>
): Promise<void> {
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(progress)) {
    if (v !== undefined) data[k] = String(v);
  }
  if (Object.keys(data).length > 0) {
    await redis.hset(jobKey(jobId), data);
  }
}

/**
 * 获取任务进度
 */
export async function getProgress(
  jobId: string
): Promise<ScrapeJobProgress | null> {
  const data = await redis.hgetall(jobKey(jobId));
  if (!data || !data.status) return null;

  return {
    status: data.status as ScrapeJobProgress["status"],
    processedCount: parseInt(data.processedCount || "0", 10),
    totalCount: parseInt(data.totalCount || "0", 10),
    insertedCount: parseInt(data.insertedCount || "0", 10),
    skippedCount: parseInt(data.skippedCount || "0", 10),
    mergedCount: parseInt(data.mergedCount || "0", 10),
    errorMessage: data.errorMessage || undefined,
  };
}

/**
 * 标记任务完成，释放运行锁
 */
export async function complete(
  jobId: string,
  stats: Omit<ScrapeJobProgress, "status">
): Promise<void> {
  await prisma.scrapeJob.update({
    where: { id: jobId },
    data: {
      status: "COMPLETED",
      completedAt: new Date(),
      ...stats,
    },
  });

  await updateProgress(jobId, { ...stats, status: "completed" });
  await redis.del(RUNNING_KEY);
  await redis.del(checkpointKey(jobId));
}

/**
 * 标记任务失败
 */
export async function fail(jobId: string, error: string): Promise<void> {
  await prisma.scrapeJob.update({
    where: { id: jobId },
    data: {
      status: "FAILED",
      completedAt: new Date(),
      errorMessage: error,
    },
  });

  await updateProgress(jobId, { status: "failed", errorMessage: error });
  await redis.del(RUNNING_KEY);
}

/**
 * 设置断点续爬 checkpoint
 */
export async function setCheckpoint(
  jobId: string,
  source: ScrapeSource,
  page: number
): Promise<void> {
  await redis.hset(checkpointKey(jobId), source, String(page));
}

/**
 * 获取断点续爬 checkpoint
 */
export async function getCheckpoint(
  jobId: string,
  source: ScrapeSource
): Promise<number | null> {
  const val = await redis.hget(checkpointKey(jobId), source);
  return val ? parseInt(val, 10) : null;
}
