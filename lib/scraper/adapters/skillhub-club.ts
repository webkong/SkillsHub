import type { RawSkillItem, ScrapeAdapter, ScrapeProgress, ScrapeSource } from "../types";
import { acquire, resetBackoff } from "../rate-limiter";

const BASE_URL = "https://www.skillhub.club/skills";

export class SkillHubClubAdapter implements ScrapeAdapter {
  source: ScrapeSource = "skillhub_club";

  async *scrape(
    onProgress: (p: ScrapeProgress) => void
  ): AsyncGenerator<RawSkillItem[]> {
    await acquire(this.source);

    try {
      const res = await fetch(BASE_URL, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
      });

      if (!res.ok) {
        return;
      }

      const html = await res.text();
      const items = this.parseHtml(html);

      if (items.length > 0) {
        yield items;
        onProgress({ processed: items.length, total: items.length });
      }

      await resetBackoff(this.source);
    } catch {
      // 站点数据较少，失败时静默跳过
    }
  }

  private parseHtml(html: string): RawSkillItem[] {
    const items: RawSkillItem[] = [];

    // 简单正则提取 skill 信息
    // skillhub.club 结构较简单，提取名称和描述
    const skillBlocks = html.split(/(?=<(?:div|article|section)[^>]*class[^>]*skill)/i);

    for (const block of skillBlocks) {
      // 提取名称
      const nameMatch = block.match(/<h[1-6][^>]*>([^<]+)<\/h[1-6]>/i);
      const name = nameMatch ? nameMatch[1].trim() : "";
      if (!name || name.length < 2) continue;

      // 提取描述
      const descMatch = block.match(/<p[^>]*>([^<]{10,})<\/p>/i);
      const description = descMatch ? descMatch[1].trim() : "";

      // 提取链接（可能包含 GitHub URL）
      const linkMatch = block.match(/href="(https:\/\/github\.com\/[^"]+)"/i);
      const githubUrl = linkMatch ? linkMatch[1] : undefined;

      items.push({
        name,
        description,
        githubUrl,
        sourceUrl: BASE_URL,
      });
    }

    return items;
  }

  async dispose(): Promise<void> {
    // HTTP 适配器无需清理
  }
}
