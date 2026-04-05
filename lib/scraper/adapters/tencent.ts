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

export class TencentAdapter implements ScrapeAdapter {
  source: ScrapeSource = "tencent";

  async *scrape(
    onProgress: (p: ScrapeProgress) => void,
    _options?: ScrapeOptions
  ): AsyncGenerator<RawSkillItem[]> {
    let page = 1;
    let hasMore = true;
    let totalProcessed = 0;
    let total = 0;

    while (hasMore) {
      try {
        const url = `${API_URL}?page=${page}&pageSize=${PAGE_SIZE}&sortBy=score&order=desc`;
        const res = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
            Accept: "application/json",
          },
        });

        if (!res.ok) break;

        const data: TencentResponse = await res.json();
        if (data.code !== 0 || !data.data?.skills?.length) break;

        if (total === 0) total = data.data.total;

        const items: RawSkillItem[] = data.data.skills.map((s) => ({
          name: s.name,
          description: s.description,
          // 把中文描述和分类放在 tags 里传递（复用现有字段）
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
          githubUrl: undefined, // 腾讯没有 githubUrl，用 slug 匹配
          sourceUrl: s.homepage || `https://skillhub.tencent.com`,
          updatedAt: undefined,
        }));

        yield items;
        totalProcessed += items.length;
        onProgress({ processed: totalProcessed, total });

        hasMore = totalProcessed < total;
        page++;
      } catch {
        break;
      }
    }
  }

  async dispose(): Promise<void> {}
}
