import { chromium, type Browser, type Page } from "playwright";
import type { RawSkillItem, ScrapeAdapter, ScrapeProgress, ScrapeSource, ScrapeOptions } from "../types";
import { acquire, resetBackoff, backoff } from "../rate-limiter";

const BASE_URL = "https://skillsmp.com";
const CATEGORIES = [
  "tools", "business", "development", "data-ai",
  "testing-security", "devops", "documentation",
  "content-media", "research", "lifestyle", "databases", "blockchain",
];

// 每个分类最多爬取的页数（避免 57 万条全量）
const MAX_PAGES_PER_CATEGORY = 50;

export class SkillsMPAdapter implements ScrapeAdapter {
  source: ScrapeSource = "skillsmp";
  private browser: Browser | null = null;

  async *scrape(
    onProgress: (p: ScrapeProgress) => void,
    _options?: ScrapeOptions
  ): AsyncGenerator<RawSkillItem[]> {
    this.browser = await chromium.launch({ headless: true });
    const context = await this.browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    });

    let totalProcessed = 0;

    for (const category of CATEGORIES) {
      let page = 1;
      let hasMore = true;
      let consecutiveErrors = 0;

      while (hasMore && page <= MAX_PAGES_PER_CATEGORY) {
        await acquire(this.source);
        const browserPage = await context.newPage();

        try {
          const url = `${BASE_URL}/categories/${category}?page=${page}`;
          await browserPage.goto(url, { waitUntil: "networkidle", timeout: 60000 });
          await browserPage.waitForTimeout(2000);

          const items = await this.extractItems(browserPage, category);

          if (items.length === 0) {
            hasMore = false;
          } else {
            yield items;
            totalProcessed += items.length;
            onProgress({ processed: totalProcessed, total: 0, currentPage: page });
            page++;
            consecutiveErrors = 0;
          }

          await resetBackoff(this.source);
        } catch (err) {
          const status = (err as { status?: number }).status;
          if (status === 429) {
            await backoff(this.source);
            continue;
          }
          consecutiveErrors++;
          if (consecutiveErrors >= 3) {
            hasMore = false;
          }
          page++;
        } finally {
          await browserPage.close();
        }
      }
    }

    await context.close();
  }

  private async extractItems(page: Page, category: string): Promise<RawSkillItem[]> {
    return page.evaluate((cat: string) => {
      const items: Array<{
        name: string;
        description?: string;
        author?: string;
        stars?: number;
        category?: string;
        favorites?: number;
        updatedAt?: string;
        githubUrl?: string;
        sourceUrl: string;
      }> = [];

      const cards = document.querySelectorAll("a[href*='/skills/']");
      cards.forEach((card) => {
        const text = card.textContent || "";
        const href = card.getAttribute("href") || "";
        const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

        // skill 名称（.md 文件名）
        const nameMatch = lines[0] || "";
        const name = nameMatch.replace(/\.md$/i, "").trim();
        if (!name || name.length < 2) return;

        // stars（如 "345.7k"）
        const starsMatch = text.match(/([\d.]+)\s*k/i);
        const stars = starsMatch ? Math.round(parseFloat(starsMatch[1]) * 1000) : 0;

        // 描述
        const desc = lines.slice(1).find((l) => l.length > 20) || "";

        // 作者
        const authorMatch = text.match(/from\s+"([^"]+)"/);
        const author = authorMatch ? authorMatch[1] : undefined;

        // 日期
        const dateMatch = text.match(/\d{4}-\d{2}-\d{2}/);

        // GitHub URL：从 href 路径推断 org/repo
        // 格式: /skills/org-repo-path-to-skill-md
        const slugPart = href.replace(/^\/skills\//, "");
        const segments = slugPart.split("-");
        let githubUrl: string | undefined;
        if (segments.length >= 2) {
          // 尝试提取 org 和 repo（前两段）
          githubUrl = `https://github.com/${segments[0]}/${segments[1]}`;
        }

        items.push({
          name,
          description: desc,
          author,
          stars,
          category: cat,
          updatedAt: dateMatch ? dateMatch[0] : undefined,
          githubUrl,
          sourceUrl: `https://skillsmp.com${href}`,
        });
      });

      return items;
    }, category);
  }

  async dispose(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
