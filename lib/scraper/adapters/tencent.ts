import { chromium, type Browser, type Page } from "playwright";
import type { RawSkillItem, ScrapeAdapter, ScrapeProgress, ScrapeSource } from "../types";
import { acquire, resetBackoff } from "../rate-limiter";

const BASE_URL = "https://skillhub.tencent.com";

export class TencentAdapter implements ScrapeAdapter {
  source: ScrapeSource = "tencent";
  private browser: Browser | null = null;

  async *scrape(
    onProgress: (p: ScrapeProgress) => void
  ): AsyncGenerator<RawSkillItem[]> {
    this.browser = await chromium.launch({ headless: true });
    const context = await this.browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    });

    let totalProcessed = 0;
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      await acquire(this.source);
      const browserPage = await context.newPage();

      try {
        // 腾讯 SkillHub 使用分页
        const url = page === 1 ? BASE_URL : `${BASE_URL}?page=${page}`;
        await browserPage.goto(url, { waitUntil: "networkidle", timeout: 60000 });
        await browserPage.waitForTimeout(3000);

        const items = await this.extractItems(browserPage);

        if (items.length === 0) {
          hasMore = false;
        } else {
          yield items;
          totalProcessed += items.length;
          onProgress({ processed: totalProcessed, total: 0, currentPage: page });
          page++;
          await resetBackoff(this.source);
        }
      } catch {
        // 错误时尝试下一页，最多重试
        if (page > 100) hasMore = false;
        page++;
      } finally {
        await browserPage.close();
      }
    }

    await context.close();
  }

  private async extractItems(page: Page): Promise<RawSkillItem[]> {
    return page.evaluate(() => {
      const items: Array<{
        name: string;
        description?: string;
        category?: string;
        downloads?: number;
        stars?: number;
        version?: string;
        githubUrl?: string;
        sourceUrl: string;
      }> = [];

      // 提取 skill 卡片
      const cards = document.querySelectorAll("[class*='skill'], [class*='card']");
      cards.forEach((card) => {
        const text = card.textContent || "";
        const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length < 2) return;

        const name = lines[0]?.replace(/^[A-Z]/, (m) => m).trim() || "";
        if (!name || name.length < 2 || name.length > 100) return;

        // 解析下载量（如 "24.6 万"）
        const dlMatch = text.match(/([\d.]+)\s*万/);
        const downloads = dlMatch ? Math.round(parseFloat(dlMatch[1]) * 10000) : 0;

        // 解析 stars
        const starsMatch = text.match(/([\d,.]+)\s*(?:千|$)/);
        const stars = starsMatch
          ? Math.round(parseFloat(starsMatch[1].replace(",", "")) * (text.includes("千") ? 1000 : 1))
          : 0;

        // 解析版本
        const versionMatch = text.match(/v([\d.]+)/);
        const version = versionMatch ? versionMatch[1] : undefined;

        // 描述
        const desc = lines.find((l) => l.length > 15 && !l.match(/^\d/)) || "";

        items.push({
          name,
          description: desc,
          downloads,
          stars,
          version,
          sourceUrl: `${window.location.origin}`,
        });
      });

      return items;
    });
  }

  async dispose(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
