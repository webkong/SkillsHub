import { prisma } from "@/lib/db";

/**
 * 外部分类 → 本地分类 slug 映射表
 * 覆盖 skillsmp.com 和 skillhub.tencent.com 的分类体系
 */
const CATEGORY_ALIAS: Record<string, string> = {
  // skillsmp 分类
  tools: "tools",
  business: "business",
  development: "development",
  "data-ai": "data-ai",
  "data & ai": "data-ai",
  "testing-security": "testing-security",
  "testing & security": "testing-security",
  devops: "devops",
  documentation: "documentation",
  "content-media": "content-media",
  "content & media": "content-media",
  research: "research",
  lifestyle: "lifestyle",
  databases: "databases",
  blockchain: "blockchain",
  // tencent 分类（中文）
  "ai 智能": "data-ai",
  "ai智能": "data-ai",
  开发工具: "development",
  效率提升: "tools",
  数据分析: "data-ai",
  内容创作: "content-media",
  安全合规: "testing-security",
  通讯协作: "business",
  多媒体: "content-media",
  搜索研究: "research",
  信息处理: "tools",
  浏览器自动化: "tools",
  办公协同: "business",
};

const DEFAULT_CATEGORY_SLUG = "uncategorized";

let defaultCategoryId: string | null = null;

/**
 * 确保"未分类"默认分类存在
 */
async function ensureDefaultCategory(): Promise<string> {
  if (defaultCategoryId) return defaultCategoryId;

  const existing = await prisma.category.findUnique({
    where: { slug: DEFAULT_CATEGORY_SLUG },
  });

  if (existing) {
    defaultCategoryId = existing.id;
    return existing.id;
  }

  const created = await prisma.category.create({
    data: { name: "未分类", slug: DEFAULT_CATEGORY_SLUG },
  });

  defaultCategoryId = created.id;
  return created.id;
}

/**
 * 将外部分类映射到本地 categoryId
 * 无法匹配时回退到"未分类"
 */
export async function mapCategory(
  externalCategory: string | null
): Promise<string> {
  if (!externalCategory || !externalCategory.trim()) {
    return ensureDefaultCategory();
  }

  const normalized = externalCategory.trim().toLowerCase();

  // 先查别名映射
  const mappedSlug = CATEGORY_ALIAS[normalized];
  if (mappedSlug) {
    const cat = await prisma.category.findUnique({
      where: { slug: mappedSlug },
    });
    if (cat) return cat.id;
  }

  // 直接用 slug 查
  const direct = await prisma.category.findUnique({
    where: { slug: normalized },
  });
  if (direct) return direct.id;

  // 模糊匹配：名称包含
  const fuzzy = await prisma.category.findFirst({
    where: {
      OR: [
        { name: { contains: externalCategory, mode: "insensitive" } },
        { slug: { contains: normalized } },
      ],
    },
  });
  if (fuzzy) return fuzzy.id;

  return ensureDefaultCategory();
}
