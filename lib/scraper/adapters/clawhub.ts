import { chromium, type Browser, type Page } from "playwright";
import type { RawSkillItem, ScrapeAdapter, ScrapeProgress, ScrapeSource, ScrapeOptions } from "../types";
import { acquire } from "../rate-limiter";
import { prisma } from "@/lib/db";

const CONVEX_API = "https://wry-manatee-359.convex.cloud/api/query";
const BASE_URL = "https://clawhub.ai/skills?sort=stars&dir=desc";
const PAGE_SIZE = 200;
const MAX_RETRIES = 3;

interface ConvexSkill {
  skill: {
    displayName: string;
    slug: string;
    summary?: string;
    stats?: {
      stars?: number;
      downloads?: number;
      installsAllTime?: number;
      installsCurrent?: number;
    };
    updatedAt?: number;
  };
  owner?: {
    handle?: string;
    displayName?: string;
    image?: string;
  };
  ownerHandle?: string;
  latestVersion?: {
    version?: string;
  };
}

interface ConvexResponse {
  status: string;
  value: {
    hasMore: boolean;
    nextCursor: string | null;
    page: ConvexSkill[];
  };
}

export class ClawHubAdapter implements ScrapeAdapter {
  source: ScrapeSource = "clawhub";
  private browser: Browser | null = null;

  async *scrape(
    onProgress: (p: ScrapeProgress) => void,
    options?: ScrapeOptions
  ): AsyncGenerator<RawSkillItem[]> {
    const mode = options?.mode || "full";

    // 优先用 Convex API 直接拉取
    let apiSuccess = false;
    try {
      let count = 0;
      for await (const batch of this.scrapeViaApi(onProgress, mode)) {
        yield batch;
        count += batch.length;
        apiSuccess = true;
      }
      if (count > 0) return;
    } catch {
      console.warn("[clawhub] API 方式失败，回退到浏览器模式");
    }

    // API 失败或无数据时，用浏览器兜底（仅全量模式）
    if (!apiSuccess && mode === "full") {
      yield* this.scrapeViaBrowser(onProgress);
    }
  }
  /**
   * 方式一：直接调用 Convex API 分页拉取
   */
  private async *scrapeViaApi(
    onProgress: (p: ScrapeProgress) => void,
    mode: "full" | "incremental"
  ): AsyncGenerator<RawSkillItem[]> {
    let cursor: string | null = null;
    let hasMore = true;
    let totalProcessed = 0;
    let retries = 0;
    let consecutiveSkips = 0;
    const MAX_CONSECUTIVE_SKIPS = 50; // 增量模式连续 50 条已存在则停止
    const seenSlugs = new Set<string>();
    let consecutiveDuplicatePages = 0;
    const MAX_DUPLICATE_PAGES = 3; // 全量模式连续 3 页全重复则停止

    // 增量模式：获取本地最新的 updatedAt 时间戳
    let lastSyncTime: Date | null = null;
    if (mode === "incremental") {
      const latest = await prisma.scrapedSkill.findFirst({
        where: { source: "CLAWHUB" },
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      });
      lastSyncTime = latest?.updatedAt || null;
    }

    while (hasMore) {
      try {
        const args: Record<string, unknown> = {
          dir: "desc",
          highlightedOnly: false,
          nonSuspiciousOnly: false,
          numItems: PAGE_SIZE,
          sort: mode === "incremental" ? "updated" : "stars",
        };
        if (cursor) {
          args.cursor = cursor;
        }

        const res = await fetch(CONVEX_API, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
          },
          body: JSON.stringify({
            path: "skills:listPublicPageV4",
            format: "convex_encoded_json",
            args: [args],
          }),
        });

        if (res.status === 429) {
          await new Promise((r) => setTimeout(r, 5000));
          continue;
        }

        if (!res.ok) {
          retries++;
          if (retries >= MAX_RETRIES) break;
          continue;
        }

        const data: ConvexResponse = await res.json();

        if (data.status !== "success" || !data.value?.page) {
          retries++;
          if (retries >= MAX_RETRIES) break;
          continue;
        }

        const items = data.value.page
          .map((entry) => this.toRawSkillItem(entry))
          .filter((item): item is RawSkillItem => item !== null);

        if (items.length > 0) {
          yield items;
          totalProcessed += items.length;
          onProgress({ processed: totalProcessed, total: 0 });
        }

        // 全量模式：检测重复页，防止 Convex API hasMore 永远为 true 的无限循环
        if (mode === "full") {
          const newSlugs = items.filter((i) => {
            const slug = i.sourceUrl;
            if (seenSlugs.has(slug)) return false;
            seenSlugs.add(slug);
            return true;
          });
          if (newSlugs.length === 0) {
            consecutiveDuplicatePages++;
            if (consecutiveDuplicatePages >= MAX_DUPLICATE_PAGES) break;
          } else {
            consecutiveDuplicatePages = 0;
          }
        }

        // 增量模式：检查是否可以提前停止
        if (mode === "incremental" && lastSyncTime) {
          for (const entry of data.value.page) {
            const updatedAt = entry.skill?.updatedAt;
            if (updatedAt && new Date(updatedAt) <= lastSyncTime) {
              consecutiveSkips++;
            } else {
              consecutiveSkips = 0;
            }
          }
          if (consecutiveSkips >= MAX_CONSECUTIVE_SKIPS) {
            // 连续遇到旧数据，停止拉取
            break;
          }
        }

        hasMore = data.value.hasMore;
        cursor = data.value.nextCursor;
        retries = 0;
      } catch {
        retries++;
        if (retries >= MAX_RETRIES) break;
      }
    }
  }

  /**
   * 方式二：浏览器滚动加载兜底
   */
  private async *scrapeViaBrowser(
    onProgress: (p: ScrapeProgress) => void
  ): AsyncGenerator<RawSkillItem[]> {
    this.browser = await chromium.launch({ headless: true });
    const context = await this.browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    });

    const page = await context.newPage();
    const seen = new Set<string>();
    let totalProcessed = 0;

    await acquire(this.source);
    await page.goto(BASE_URL, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(5000);

    let noNewDataRounds = 0;

    while (noNewDataRounds < 10) {
      const items = await this.extractFromDom(page);
      const newItems = items.filter((i) => {
        if (seen.has(i.sourceUrl)) return false;
        seen.add(i.sourceUrl);
        return true;
      });

      if (newItems.length > 0) {
        yield newItems;
        totalProcessed += newItems.length;
        onProgress({ processed: totalProcessed, total: 0 });
        noNewDataRounds = 0;
      } else {
        noNewDataRounds++;
      }

      // 检查是否还有更多
      const hasMore = await page.evaluate(() =>
        (document.body.textContent || "").includes("Scroll to load more")
      );
      if (!hasMore) break;

      await acquire(this.source);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(3000);
    }

    await page.close();
    await context.close();
  }

  private async extractFromDom(page: Page): Promise<RawSkillItem[]> {
    return page.evaluate(() => {
      const items: Array<{
        name: string;
        description?: string;
        author?: string;
        version?: string;
        githubUrl?: string;
        sourceUrl: string;
      }> = [];

      const links = document.querySelectorAll("a[href]");
      links.forEach((link) => {
        const href = link.getAttribute("href") || "";
        const match = href.match(/^\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)$/);
        if (!match) return;
        const [, authorSlug, skillSlug] = match;
        if (["skills", "plugins", "about", "search", "auth", "api"].includes(authorSlug)) return;

        const text = link.textContent || "";
        const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length < 2) return;

        const nameVersionMatch = lines[0]?.match(/^(.+?)\s+v?([\d.]+)/);
        const name = nameVersionMatch ? nameVersionMatch[1].trim() : lines[0]?.trim() || "";
        const version = nameVersionMatch ? nameVersionMatch[2] : undefined;
        if (!name || name.length < 2) return;

        const desc = lines.slice(1).filter((l) => !l.startsWith("@")).sort((a, b) => b.length - a.length)[0] || "";
        const authorLine = lines.find((l) => l.startsWith("@"));

        items.push({
          name,
          description: desc,
          author: authorLine || `@${authorSlug}`,
          version,
          githubUrl: `https://github.com/openclaw/skills/tree/main/skills/${authorSlug}/${skillSlug}`,
          sourceUrl: `https://clawhub.ai${href}`,
        });
      });

      return items;
    });
  }

  private toRawSkillItem(entry: ConvexSkill): RawSkillItem | null {
    const skill = entry.skill;
    if (!skill?.slug) return null;

    const ownerHandle = entry.ownerHandle || entry.owner?.handle || "";
    const name = skill.displayName || skill.slug;
    const authorAvatar = entry.owner?.image || undefined;

    return {
      name,
      description: skill.summary || undefined,
      author: ownerHandle ? `@${ownerHandle}` : undefined,
      authorAvatar,
      version: entry.latestVersion?.version || undefined,
      stars: skill.stats?.stars || 0,
      downloads: skill.stats?.installsAllTime || skill.stats?.downloads || 0,
      githubUrl: ownerHandle && skill.slug
        ? `https://github.com/openclaw/skills/tree/main/skills/${ownerHandle}/${skill.slug}`
        : undefined,
      sourceUrl: ownerHandle
        ? `https://clawhub.ai/${ownerHandle}/${skill.slug}`
        : `https://clawhub.ai/skills`,
    };
  }

  async dispose(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
