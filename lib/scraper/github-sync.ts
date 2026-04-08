import { prisma } from "@/lib/db";
import { redis } from "@/lib/redis";
import * as queue from "./queue";
import { refreshSkillContent } from "./skill-content";

const GITHUB_API = "https://api.github.com";
const DELAY_MS = 800;

interface GitHubRepo {
  stargazers_count: number;
  forks_count: number;
  description: string | null;
  topics: string[];
  pushed_at: string | null;
}

class TokenPool {
  private tokens: string[];

  constructor() {
    const raw = process.env.GITHUB_TOKENS || process.env.GITHUB_TOKEN || "";
    this.tokens = raw.split(",").map((t) => t.trim()).filter(Boolean);
    if (this.tokens.length === 0) throw new Error("GITHUB_TOKENS 未配置");
  }

  get(index: number): string {
    return this.tokens[index % this.tokens.length];
  }

  get count() {
    return this.tokens.length;
  }
}

function extractOwnerRepo(url: string): { owner: string; repo: string } | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/]+)/);
  return m ? { owner: m[1], repo: m[2] } : null;
}

async function fetchRepo(owner: string, repo: string, token: string): Promise<GitHubRepo | null | "not_found"> {
  try {
    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "SkillsHub-Scraper",
      },
    });
    if (res.status === 404) return "not_found";
    if (res.status === 403 || res.status === 429) {
      const reset = res.headers.get("x-ratelimit-reset");
      if (reset) {
        const wait = Math.max(0, parseInt(reset, 10) * 1000 - Date.now()) + 1000;
        await new Promise((r) => setTimeout(r, Math.min(wait, 60000)));
      }
      return null;
    }
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function syncGitHubInfo(options?: {
  limit?: number;
}): Promise<{ synced: number; skipped: number; failed: number }> {
  const pool = new TokenPool();
  const limit = options?.limit || 0;
  const concurrency = pool.count;

  // 确保 Redis 连接
  if (redis.status !== "ready") {
    await redis.connect().catch(() => {});
  }

  // 创建任务（数据库 + Redis）
  const job = await prisma.scrapeJob.create({
    data: { type: "GITHUB_SYNC", status: "RUNNING", startedAt: new Date() },
  });

  const skills = await prisma.scrapedSkill.findMany({
    where: { githubUrl: { not: null } },
    orderBy: [{ githubSyncedAt: "asc" }, { stars: "desc" }],
    take: limit || undefined,
    select: { id: true, githubUrl: true, githubSyncedAt: true },
  });

  // 初始化 Redis 进度
  await queue.updateProgress(job.id, {
    status: "running",
    totalCount: skills.length,
    processedCount: 0,
    insertedCount: 0,
    skippedCount: 0,
    mergedCount: 0,
  });

  let synced = 0;
  let skipped = 0;
  let failed = 0;
  let processed = 0;
  const repoCache = new Map<string, GitHubRepo | null | "not_found">();
  let stopped = false;

  try {
    const chunks: typeof skills[] = Array.from({ length: concurrency }, () => []);
    skills.forEach((s, i) => chunks[i % concurrency].push(s));

    const workers = chunks.map(async (chunk, workerIdx) => {
      const token = pool.get(workerIdx);

      for (const skill of chunk) {
        if (stopped) return;
        if (await queue.shouldStop(job.id)) { stopped = true; return; }

        const parsed = extractOwnerRepo(skill.githubUrl!);
        if (!parsed) {
          skipped++;
          processed++;
          await prisma.scrapedSkill.update({
            where: { id: skill.id },
            data: { githubSyncedAt: new Date() },
          });
          continue;
        }

        const cacheKey = `${parsed.owner}/${parsed.repo}`;
        let repoData: GitHubRepo | null | "not_found";

        if (repoCache.has(cacheKey)) {
          repoData = repoCache.get(cacheKey)!;
        } else {
          await new Promise((r) => setTimeout(r, DELAY_MS));
          repoData = await fetchRepo(parsed.owner, parsed.repo, token);
          repoCache.set(cacheKey, repoData);
        }

        if (repoData === "not_found") {
          // 仓库不存在，清空错误的 githubUrl
          await prisma.scrapedSkill.update({
            where: { id: skill.id },
            data: { githubUrl: null, githubSyncedAt: new Date() },
          });
          failed++;
        } else if (repoData) {
          await prisma.scrapedSkill.update({
            where: { id: skill.id },
            data: {
              githubStars: repoData.stargazers_count,
              githubForks: repoData.forks_count,
              githubTopics: repoData.topics || [],
              githubDescription: repoData.description,
              githubSyncedAt: new Date(),
            },
          });

          // 检查仓库是否有更新，有则刷新 SkillContent
          const pushedAt = repoData.pushed_at ? new Date(repoData.pushed_at) : null;
          const lastSynced = skill.githubSyncedAt;
          const needContentRefresh = !lastSynced || (pushedAt && pushedAt > lastSynced);

          if (needContentRefresh) {
            await refreshSkillContent(skill.id, skill.githubUrl!, token);
          }

          synced++;
        } else {
          await prisma.scrapedSkill.update({
            where: { id: skill.id },
            data: { githubSyncedAt: new Date() },
          });
          failed++;
        }

        processed++;

        // 每个 worker 每处理一条就更新 Redis 进度 + 心跳
        await queue.updateProgress(job.id, {
          status: "running",
          processedCount: processed,
          totalCount: skills.length,
          insertedCount: synced,
          skippedCount: skipped,
          mergedCount: failed, // 复用 mergedCount 字段存 failed
        });
      }
    });

    await Promise.all(workers);

    // 完成：写数据库 + 清理 Redis
    await prisma.scrapeJob.update({
      where: { id: job.id },
      data: {
        status: stopped ? "FAILED" : "COMPLETED",
        completedAt: new Date(),
        processedCount: processed,
        totalCount: skills.length,
        insertedCount: synced,
        skippedCount: skipped,
        failedCount: failed,
        errorMessage: stopped ? "用户手动停止" : null,
      },
    });
    await queue.updateProgress(job.id, {
      status: stopped ? "failed" : "completed",
      processedCount: processed,
      totalCount: skills.length,
      insertedCount: synced,
      skippedCount: skipped,
    });
    await queue.clearStop(job.id);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await prisma.scrapeJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        processedCount: processed,
        insertedCount: synced,
        skippedCount: skipped,
        failedCount: failed,
        errorMessage: msg,
      },
    });
    await queue.updateProgress(job.id, { status: "failed", errorMessage: msg });
    await queue.clearStop(job.id);
  }

  return { synced, skipped, failed };
}
