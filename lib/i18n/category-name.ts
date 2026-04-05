import type { Messages } from "./types"

/**
 * 根据 slug 获取分类的翻译名称，未匹配时回退到数据库原始名称
 */
export function getCategoryName(
  t: Messages,
  slug: string,
  fallbackName: string
): string {
  return t.categoryNames[slug] || fallbackName
}
