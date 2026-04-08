import { prisma } from "@/lib/db";
import type { ScrapeSource, ScrapeAdapter, RawSkillItem, DedupeStats, ScrapeMode } from "./types";
import { SCRAPE_SOURCE_MAP } from "./types";
import { normalize } from "./normalizer";
import { mapCategory } from "./category-mapper";
import { deduplicate, applyDedupeResult } from "./deduplicator";
import { mergeTencentData } from "./merge";
import * as queue from "./queue";
import { SkillsMPAdapter } from "./adapters/skillsmp";
import { ClawHubAdapter } from "./adapters/clawhub";
import { TencentAdapter } from "./adapters/tencent";
import { SkillHubClubAdapter } from "./adapters/skillhub-club";

const MAX_CONSECUTIVE_ERRORS = 50;

function createAdapter(source: ScrapeSource): ScrapeAdapter {
  switch (source) {
    case "skillsmp":
      return new SkillsMPAdapter();
    case "clawhub":
      return new ClawHubAdapter();
    case "tencent":
      return new TencentAdapter();
    case "skillhub_club":
      return new SkillHubClubAdapter();
  }
}

/**
 * 处理一批原始数据：存储 → 标准化 → 分类映射 → 去重 → 写入
 */
async function processBatch(
  jobId: string,
  source: ScrapeSource,
  items: RawSkillItem[],
  stats: DedupeStats
): Promise<void> {
  const prismaSource = SCRAPE_SOURCE_MAP[source];

  for (const raw of items) {
    try {
      // 1. 存储原始数据（按 source+sourceUrl 去重，只保留最新）
      const rawRecord = await prisma.rawSkillData.upsert({
        where: {
          source_sourceUrl: {
            source: prismaSource,
            sourceUrl: raw.sourceUrl,
          },
        },
        update: {
          jobId,
          githubUrl: raw.githubUrl || null,
          rawData: JSON.parse(JSON.stringify(raw)),
          status: "pending",
          errorReason: null,
        },
        create: {
          jobId,
          source: prismaSource,
          sourceUrl: raw.sourceUrl,
          githubUrl: raw.githubUrl || null,
          rawData: JSON.parse(JSON.stringify(raw)),
        },
      });

      // 2. 标准化
      const normalized = normalize(raw, source);
      stats.totalCount++;

      // 3. 缺少 githubUrl 时记录警告但仍处理
      if (!normalized.isComplete) {
        // 仍然导入，只是标记为不完整
      }

      // 4. 分类映射
      const categoryId = await mapCategory(normalized.categorySlug);

      // 5. 去重
      const dedupeResult = await deduplicate(normalized);

      // 6. 写入
      const skillId = await applyDedupeResult(
        normalized,
        dedupeResult,
        categoryId,
        rawRecord.id
      );

      // 7. 更新原始数据状态
      await prisma.rawSkillData.update({
        where: { id: rawRecord.id },
        data: {
          status: dedupeResult.action === "insert" ? "imported"
            : dedupeResult.action === "merge" ? "merged"
            : "skipped",
          skillId,
          errorReason: dedupeResult.reason || null,
        },
      });

      // 8. 更新统计
      if (dedupeResult.action === "insert") stats.insertedCount++;
      else if (dedupeResult.action === "skip") stats.skippedCount++;
      else if (dedupeResult.action === "merge") stats.mergedCount++;
    } catch (err) {
      stats.totalCount++;
      stats.skippedCount++;
      console.error(`[scraper] 处理失败: ${raw.name}`, err);
    }
  }
}

/**
 * 执行爬取任务
 */
export async function run(jobId: string, sources: ScrapeSource[], mode: ScrapeMode = "full"): Promise<void> {
  await prisma.scrapeJob.update({
    where: { id: jobId },
    data: { status: "RUNNING", startedAt: new Date() },
  });
  await queue.updateProgress(jobId, { status: "running" });

  const stats: DedupeStats = {
    totalCount: 0,
    insertedCount: 0,
    skippedCount: 0,
    mergedCount: 0,
  };

  let consecutiveErrors = 0;

  try {
    for (const source of sources) {
      const adapter = createAdapter(source);

      try {
        const generator = adapter.scrape((progress) => {
          queue.updateProgress(jobId, {
            processedCount: stats.totalCount,
            totalCount: progress.total || stats.totalCount,
          });
        }, { mode });

        for await (const batch of generator) {
          // 检查是否被请求停止
          if (await queue.shouldStop(jobId)) {
            await adapter.dispose();
            throw new Error("用户手动停止");
          }

          await processBatch(jobId, source, batch, stats);
          consecutiveErrors = 0;

          // 实时更新进度
          await queue.updateProgress(jobId, {
            processedCount: stats.totalCount,
            insertedCount: stats.insertedCount,
            skippedCount: stats.skippedCount,
            mergedCount: stats.mergedCount,
          });

          // 连续错误检查
          if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
            throw new Error(`连续 ${MAX_CONSECUTIVE_ERRORS} 条数据处理失败，任务中止`);
          }
        }
      } finally {
        await adapter.dispose();
      }
    }

    await queue.complete(jobId, {
      processedCount: stats.totalCount,
      totalCount: stats.totalCount,
      insertedCount: stats.insertedCount,
      skippedCount: stats.skippedCount,
      mergedCount: stats.mergedCount,
    });

    // 腾讯爬取完成后自动触发合并
    if (sources.includes("tencent")) {
      console.log("[engine] 腾讯爬取完成，开始合并数据到 ScrapedSkill...");
      const mergeResult = await mergeTencentData(jobId);
      console.log(`[engine] 合并完成: matched=${mergeResult.matched}, updated=${mergeResult.updated}, skipped=${mergeResult.skipped}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await queue.fail(jobId, message);
  }
}

/**
 * 获取任务状态
 */
export async function getJobStatus(jobId: string) {
  return prisma.scrapeJob.findUnique({ where: { id: jobId } });
}

/**
 * 获取所有任务
 */
export async function listJobs() {
  return prisma.scrapeJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}
