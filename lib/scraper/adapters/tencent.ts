import type { RawSkillItem, ScrapeAdapter, ScrapeProgress, ScrapeSource, ScrapeOptions } from "../types";

const API_URL = "https://api.skillhub.tencent.com/api/skills";
const PAGE_SIZE = 100;

interface TencentSkill {
  slug: string;
  name: string;
  description: string;
  description_zh: string;
  category: string;
  downloads: number;
  installs: number;
  stars: number;
  score: number;
  version: string;
  ownerName: string;
  homepage: string;
  source: string;
}

interface TencentResponse {
  code: number;
  data: {
    skills: TencentSkill[];
    total: number;
  };
}

const CONCURRENCY = 5;

export class TencentAdapter implements ScrapeAdapter {
  source: ScrapeSource = "tencent";

  async *scrape(
    onProgress: (p: ScrapeProgress) => void,
    _options?: ScrapeOptions
  ): AsyncGenerator<RawSkillItem[]> {
    // 先拉第一页获取 total
    const firstPage = await this.fetchPage(1);
    if (!firstPage) return;

    yield firstPage.items;
    onProgress({ processed: firstPage.items.length, total: firstPage.total });

    if (firstPage.items.length >= firstPage.total) return;

    const totalPages = Math.ceil(firstPage.total / PAGE_SIZE);
    let totalProcessed = firstPage.items.length;

    // 并发拉取剩余页
    for (let startPage = 2; startPage <= totalPages; startPage += CONCURRENCY) {
      const endPage = Math.min(startPage + CONCURRENCY - 1, totalPages);
      const pages = Array.from({ length: endPage - startPage + 1 }, (_, i) => startPage + i);

      const results = await Promise.all(pages.map((p) => this.fetchPage(p)));

      for (const result of results) {
        if (!result || result.items.length === 0) continue;
        yield result.items;
        totalProcessed += result.items.length;
        onProgress({ processed: totalProcessed, total: firstPage.total });
      }
    }
  }

  private async fetchPage(page: number): Promise<{ items: RawSkillItem[]; total: number } | null> {
    try {
      const url = `${API_URL}?page=${page}&pageSize=${PAGE_SIZE}&sortBy=score&order=desc`;
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
          Accept: "application/json",
        },
      });

      if (!res.ok) return null;

      const data: TencentResponse = await res.json();
      if (data.code !== 0 || !data.data?.skills?.length) return null;

      const items: RawSkillItem[] = data.data.skills.map((s) => {
        // 从 homepage 或 source 字段提取 GitHub URL
        let githubUrl: string | undefined;
        const candidates = [s.homepage, s.source].filter(Boolean);
        for (const url of candidates) {
          if (url && /github\.com\/[^/]+\/[^/]+/.test(url)) {
            githubUrl = url.replace(/\.git$/, "");
            break;
          }
        }

        return {
          name: s.name,
          description: s.description,
          tags: [
            `zh:${s.description_zh || ""}`,
            `cat:${s.category || ""}`,
            `score:${s.score || 0}`,
          ],
          author: s.ownerName ? `@${s.ownerName}` : undefined,
          version: s.version || undefined,
          stars: s.stars || 0,
          downloads: s.downloads || 0,
          category: s.category || undefined,
          githubUrl,
          sourceUrl: s.homepage || `https://skillhub.tencent.com`,
        };
      });

      return { items, total: data.data.total };
    } catch {
      return null;
    }
  }

  async dispose(): Promise<void> {}
}
