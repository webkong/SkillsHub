/**
 * 生成 skill 详情页 URL
 * 格式: /skills/{author}/{slug}
 */
export function skillUrl(author: string | null, slug: string): string {
  const authorSlug = (author || "unknown").replace(/^@/, "").toLowerCase()
  return `/skills/${authorSlug}/${slug}`
}
