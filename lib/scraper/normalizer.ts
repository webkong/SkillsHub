import type { RawSkillItem, NormalizedSkill, ScrapeSource } from "./types";

/**
 * 生成合法 slug：小写字母、数字、连字符，不以连字符开头或结尾
 */
export function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    || "unnamed";
}

/**
 * 清洗 HTML 标签和特殊字符
 */
export function stripHtml(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

/**
 * 将 stars 数转换为 0-5 评分
 * 使用对数缩放：log10(stars+1) / log10(maxStars+1) * 5
 * maxStars 设为 500000（skillsmp 最大值量级）
 */
export function starsToRating(stars: number): number {
  if (stars <= 0) return 0;
  const maxStars = 500000;
  const rating = (Math.log10(stars + 1) / Math.log10(maxStars + 1)) * 5;
  return Math.min(5, Math.round(rating * 10) / 10);
}

/**
 * 标准化原始数据为统一格式
 */
export function normalize(
  raw: RawSkillItem,
  source: ScrapeSource
): NormalizedSkill {
  const name = stripHtml(raw.name || "").trim() || "unnamed";
  const description = stripHtml(raw.description || "").trim();
  const githubUrl = raw.githubUrl?.trim() || null;

  return {
    name,
    slug: toSlug(name),
    description,
    githubUrl,
    version: raw.version?.trim() || null,
    author: raw.author?.trim() || null,
    authorAvatar: raw.authorAvatar?.trim() || null,
    categorySlug: raw.category?.trim().toLowerCase() || null,
    ratingAvg: starsToRating(raw.stars ?? 0),
    stars: raw.stars ?? 0,
    downloads: raw.downloads ?? 0,
    source,
    isComplete: !!githubUrl,
  };
}
