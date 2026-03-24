"use client"

import { TerminalHero, defaultHeroCommands } from "@/components/terminal/terminal-hero"
import { SkillCard } from "@/components/skill-card"
import { SearchBar } from "@/components/search-bar"
import type { AgentType } from "@prisma/client"

const categoryIcons: Record<string, string> = {
  writing: "📝", coding: "💻", design: "🎨", data: "📊",
  tools: "🔧", marketing: "📢", education: "📚", productivity: "⚡",
}

interface CategoryData {
  id: string
  name: string
  slug: string
  icon: string | null
  _count: { skills: number }
}

interface SkillData {
  id: string
  name: string
  slug: string
  description: string
  downloads: number
  ratingAvg: number
  ratingCount: number
  supportedAgents: AgentType[]
  author: { name: string | null }
  versions?: { version: string }[]
}

interface StackData {
  id: string
  name: string
  slug: string
  description: string
  _count: { items: number }
}

interface HomeClientProps {
  categories: CategoryData[]
  skills: SkillData[]
  stacks: StackData[]
}

export function HomeClient({ categories, skills, stacks }: HomeClientProps) {
  return (
    <div className="min-h-screen">
      {/* Hero */}
      <section className="px-4 pt-12 pb-8">
        <TerminalHero commands={defaultHeroCommands} />
      </section>

      {/* 搜索框 */}
      <section className="px-4 pb-10 max-w-2xl mx-auto">
        <SearchBar
          onSearch={(q) => {
            window.location.href = `/search?q=${encodeURIComponent(q)}`
          }}
        />
      </section>

      <div className="max-w-6xl mx-auto px-4 space-y-14 pb-20">
        {/* 热门分类 */}
        <section>
          <h2 className="font-mono text-sm text-muted-foreground mb-6">
            {"// ─── 热门分类 ─────────────────────────────────"}
          </h2>
          {categories.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {categories.map((cat) => (
                <a
                  key={cat.id}
                  href={`/categories/${cat.slug}`}
                  className="group flex flex-col items-center gap-2 p-4 rounded border border-border bg-card hover:border-primary/50 hover:shadow-[0_0_15px_rgba(34,197,94,0.1)] transition-all"
                >
                  <span className="text-2xl">
                    {cat.icon || categoryIcons[cat.slug] || "📦"}
                  </span>
                  <span className="text-sm font-medium text-foreground">{cat.name}</span>
                  <span className="text-xs text-muted-foreground font-mono">
                    {cat._count.skills}
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground font-mono text-sm">
              <span className="text-primary">$</span> 暂无分类数据
            </div>
          )}
        </section>

        {/* 精选 Skills */}
        <section>
          <h2 className="font-mono text-sm text-muted-foreground mb-6">
            {"// ─── 精选 Skills ─────────────────────────────"}
          </h2>
          {skills.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {skills.map((skill) => (
                <SkillCard
                  key={skill.id}
                  skill={{
                    id: skill.id,
                    name: skill.name,
                    version: "latest",
                    author: skill.author.name || "anonymous",
                    description: skill.description,
                    downloads: skill.downloads,
                    rating: skill.ratingAvg,
                    ratingCount: skill.ratingCount,
                    securityStatus: "passed",
                    supportedAgents: skill.supportedAgents,
                    installCommand: `skillshub install @${skill.slug}`,
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground font-mono text-sm">
              <span className="text-primary">$</span> 暂无精选 Skills
            </div>
          )}
        </section>

        {/* 推荐 Stacks */}
        <section>
          <h2 className="font-mono text-sm text-muted-foreground mb-6">
            {"// ─── 推荐 Stacks ─────────────────────────────"}
          </h2>
          {stacks.length > 0 ? (
            <div className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4 snap-x">
              {stacks.map((stack) => (
                <a
                  key={stack.id}
                  href={`/stacks/${stack.id}`}
                  className="shrink-0 w-72 rounded border border-border bg-card p-4 hover:border-primary/50 transition-colors snap-start"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span>📦</span>
                    <span className="font-mono text-sm text-foreground font-medium truncate">
                      {stack.name}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
                    {stack.description}
                  </p>
                  <div className="font-mono text-xs text-primary">
                    包含 {stack._count.items} 个 Skills
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground font-mono text-sm">
              <span className="text-primary">$</span> 暂无推荐 Stacks
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
