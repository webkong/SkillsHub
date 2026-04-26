import { searchSkills } from "@/lib/search"
import { prisma } from "@/lib/db"
import { SkillCard } from "@/components/skill-card"
import Link from "next/link"
import { en } from "@/lib/i18n/en"

const PAGE_SIZE = 20

interface SearchPageProps {
  searchParams: Promise<{ q?: string; page?: string }>
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams
  const query = params.q?.trim() || ""
  const page = Math.max(1, parseInt(params.page || "1", 10) || 1)

  if (!query) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center">
        <p className="font-mono text-muted-foreground">
          <span className="text-primary">$</span> 请输入搜索关键词
        </p>
      </div>
    )
  }

  const { results, total } = await searchSkills(query, page, PAGE_SIZE)
  const totalPages = Math.ceil(total / PAGE_SIZE)

  // 根据搜索结果 ID 查询完整 Skill 数据
  const skillIds = results.map((r) => r.id)
  const skills = skillIds.length > 0
    ? await prisma.skill.findMany({
        where: { id: { in: skillIds }, isPublished: true, visibility: "PUBLIC" },
        include: { versions: { where: { isActive: true }, select: { version: true }, take: 1 } },
      })
    : []

  // 保持搜索结果排序
  const skillMap = new Map(skills.map((s) => [s.id, s]))
  const orderedSkills = skillIds.map((id) => skillMap.get(id)).filter(Boolean) as typeof skills

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 搜索结果 ─────────────────────────────────"}
      </h1>
      <p className="font-mono text-sm text-muted-foreground mb-8">
        <span className="text-primary">$</span> search &gt; {query}
        <span className="ml-4 text-xs">共 {total} 条结果</span>
      </p>

      {orderedSkills.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {orderedSkills.map((skill) => (
              <SkillCard
                key={skill.id}
                skill={{
                  id: skill.id,
                  name: skill.name,
                  version: skill.versions[0]?.version || "latest",
                  author: skill.namespace,
                  description: skill.description,
                  downloads: skill.downloads,
                  rating: skill.ratingAvg,
                  ratingCount: skill.ratingCount,
                  securityStatus: "passed",
                  supportedAgents: skill.supportedAgents,
                  installCommand: `sklhub add ${skill.namespace}/${skill.slug}`,
                }}
              />
            ))}
          </div>

          {/* 分页 */}
          {totalPages > 1 && (
            <Pagination query={query} page={page} totalPages={totalPages} />
          )}
        </>
      ) : (
        <NoResults query={query} />
      )}
    </div>
  )
}

function Pagination({ query, page, totalPages }: { query: string; page: number; totalPages: number }) {
  const buildHref = (p: number) => `/search?q=${encodeURIComponent(query)}&page=${p}`

  return (
    <nav className="flex items-center justify-center gap-4 mt-10 font-mono text-sm">
      {page > 1 ? (
        <Link href={buildHref(page - 1)} className="px-4 py-2 rounded border border-border bg-card hover:border-primary/50 transition-colors text-foreground">
          ← 上一页
        </Link>
      ) : (
        <span className="px-4 py-2 rounded border border-border bg-card text-muted-foreground/40 cursor-not-allowed">
          ← 上一页
        </span>
      )}

      <span className="text-muted-foreground">{page} / {totalPages}</span>

      {page < totalPages ? (
        <Link href={buildHref(page + 1)} className="px-4 py-2 rounded border border-border bg-card hover:border-primary/50 transition-colors text-foreground">
          下一页 →
        </Link>
      ) : (
        <span className="px-4 py-2 rounded border border-border bg-card text-muted-foreground/40 cursor-not-allowed">
          下一页 →
        </span>
      )}
    </nav>
  )
}

async function NoResults({ query }: { query: string }) {
  const categories = await prisma.category.findMany({
    where: { parentId: null },
    select: { id: true, name: true, slug: true, icon: true },
    take: 6,
  })

  return (
    <div className="text-center py-16">
      <p className="font-mono text-sm text-muted-foreground mb-2">
        <span className="text-primary">$</span> search &gt; {query}
      </p>
      <p className="font-mono text-sm text-destructive mb-8">
        &gt; Error: 未找到匹配结果
      </p>

      {categories.length > 0 && (
        <div>
          <p className="font-mono text-sm text-muted-foreground mb-4">
            {"// 试试浏览这些分类"}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="px-4 py-2 rounded border border-border bg-card hover:border-primary/50 transition-colors font-mono text-sm text-foreground"
              >
                {cat.icon && <span className="mr-1">{cat.icon}</span>}
                {en.categoryNames[cat.slug] || cat.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
