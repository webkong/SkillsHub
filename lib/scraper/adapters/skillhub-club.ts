import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type {
  RawSkillItem,
  ScrapeAdapter,
  ScrapeProgress,
  ScrapeSource,
  ScrapeOptions,
} from "../types";

const BASE_URL = "https://www.skillhub.club/skills";

const CATEGORIES = [
  "development", "devops", "testing", "documentation", "security",
  "data", "ai-ml", "frontend", "backend", "mobile", "cloud",
  "productivity", "writing", "design", "meta", "integration",
  "communication", "research",
];

const CATEGORY_ALIAS: Record<string, string> = {
  development: "development",
  devops: "devops",
  testing: "testing-security",
  documentation: "documentation",
  security: "testing-security",
  data: "data-ai",
  "ai-ml": "data-ai",
  frontend: "development",
  backend: "development",
  mobile: "development",
  cloud: "devops",
  productivity: "tools",
  writing: "content-media",
  design: "content-media",
  meta: "tools",
  integration: "tools",
  communication: "business",
  research: "research",
};

const PER_PAGE = 48;
const CONCURRENCY = 8;

export class SkillHubClubAdapter implements ScrapeAdapter {
  source: ScrapeSource = "skillhub_club";
  private browser: Browser | null = null;
  private stopped = false;

  async *scrape(
    onProgress: (p: ScrapeProgress) => void,
    _options?: ScrapeOptions
  ): AsyncGenerator<RawSkillItem[]> {
    this.browser = await chromium.launch({ headless: true });
    const context = await this.browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    });

    // 用队列收集并发结果
    const resultQueue: RawSkillItem[][] = [];
    let totalProcessed = 0;
    let activeWorkers = 0;
    let categoryIndex = 0;
    let allDone = false;

    const startWorker = async () => {
      while (categoryIndex < CATEGORIES.length && !this.stopped) {
        const cat = CATEGORIES[categoryIndex++];
        activeWorkers++;
        try {
          await this.scrapeCategory(context, cat, (batch) => {
            resultQueue.push(batch);
            totalProcessed += batch.length;
          });
        } catch (err) {
          console.error(`[skillhub-club] ${cat} failed:`, err);
        }
        activeWorkers--;
      }
    };

    // 启动并发 worker
    const workers: Promise<void>[] = [];
    for (let i = 0; i < CONCURRENCY; i++) {
      workers.push(startWorker());
    }

    // 等待完成的 promise
    const allWorkersDone = Promise.all(workers).then(() => { allDone = true; });

    // 持续 yield 结果
    while (!allDone || resultQueue.length > 0) {
      if (resultQueue.length > 0) {
        const batch = resultQueue.shift()!;
        yield batch;
        onProgress({ processed: totalProcessed, total: 0 });
      } else {
        // 等一小段时间再检查
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    await allWorkersDone;
    await context.close();
  }

  /** 爬取单个分类的所有页 */
  private async scrapeCategory(
    context: BrowserContext,
    category: string,
    onBatch: (items: RawSkillItem[]) => void
  ): Promise<void> {
    let pageNum = 1;
    let maxPages = 1;
    let consecutiveEmpty = 0;
    let consecutiveErrors = 0;

    // 复用同一个 tab
    const bp = await context.newPage();

    try {
      // 首页：获取总数
      await this.loadPage(bp, category, 1);
      const totalCount = await this.extractTotalCount(bp);
      maxPages = totalCount > 0 ? Math.ceil(totalCount / PER_PAGE) : 1;
      console.log(`[skillhub-club] ${category}: ${totalCount} skills, ${maxPages} pages`);

      const items = await this.extractItems(bp, category);
      if (items.length > 0) {
        onBatch(items);
      } else {
        return;
      }
      pageNum = 2;

      // 后续页
      while (pageNum <= maxPages) {
        if (this.stopped) break;
        try {
          await this.loadPage(bp, category, pageNum);
          const pageItems = await this.extractItems(bp, category);

          if (pageItems.length === 0) {
            consecutiveEmpty++;
            if (consecutiveEmpty >= 2) break;
          } else {
            onBatch(pageItems);
            consecutiveEmpty = 0;
            consecutiveErrors = 0;
          }
          pageNum++;
        } catch {
          consecutiveErrors++;
          if (consecutiveErrors >= 3) break;
          pageNum++;
        }
      }
    } catch (err) {
      console.error(`[skillhub-club] ${category} error:`, err);
    } finally {
      await bp.close();
    }
  }

  private async loadPage(page: Page, category: string, pageNum: number): Promise<void> {
    const url = `${BASE_URL}?page=${pageNum}&view=list&sort=stars&per_page=${PER_PAGE}&category=${category}`;
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(1500);

    for (const text of ["Skip for now", "MAYBE LATER"]) {
      try {
        const btn = page.locator(`text="${text}"`);
        if (await btn.isVisible({ timeout: 1000 })) {
          await btn.click();
          await page.waitForTimeout(500);
        }
      } catch { /* no popup */ }
    }
  }

  private async extractTotalCount(page: Page): Promise<number> {
    return page.evaluate(() => {
      const text = document.body.textContent || "";
      const match = text.match(/([\d,]+)\s*SKILLS?\s*FOUND/i);
      if (!match) return 0;
      return parseInt(match[1].replace(/,/g, ""), 10) || 0;
    });
  }

  private async extractItems(page: Page, category: string): Promise<RawSkillItem[]> {
    const localCategory = CATEGORY_ALIAS[category] || category;

    return page.evaluate((cat: string) => {
      const items: Array<{
        name: string;
        description?: string;
        author?: string;
        stars?: number;
        category?: string;
        sourceUrl: string;
      }> = [];

      document.querySelectorAll("tr").forEach((row) => {
        const cells = row.querySelectorAll("td");
        if (cells.length < 5) return;

        const link = cells[1]?.querySelector("a[href]");
        if (!link) return;
        const href = link.getAttribute("href") || "";
        if (!href.startsWith("/skills/")) return;

        const nameEl = link.querySelector("span.font-bold");
        const name = nameEl?.textContent?.trim() || "";
        if (!name || name.length < 1) return;

        const descEl = link.querySelector("span.text-xs");
        const description = descEl?.textContent?.trim() || undefined;

        const authorEl = cells[2]?.querySelector("span");
        const authorText = authorEl?.textContent?.trim() || "";
        const author = authorText.startsWith("@") ? authorText.toLowerCase() : undefined;

        let stars = 0;
        const starsEl = cells[4]?.querySelector("span");
        const starsText = starsEl?.textContent?.trim() || "";
        const starsMatch = starsText.match(/([\d,.]+)\s*k/i);
        if (starsMatch) {
          stars = Math.round(parseFloat(starsMatch[1].replace(/,/g, "")) * 1000);
        } else {
          const numMatch = starsText.match(/([\d,]+)/);
          if (numMatch) stars = parseInt(numMatch[1].replace(/,/g, ""), 10) || 0;
        }

        items.push({
          name,
          description,
          author,
          stars: stars || undefined,
          category: cat,
          sourceUrl: `https://www.skillhub.club${href}`,
        });
      });

      return items;
    }, localCategory);
  }

  async dispose(): Promise<void> {
    this.stopped = true;
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
    }
  }
}
