"use client"

import { TerminalHero } from "@/components/terminal/terminal-hero"
import { InstallGuide } from "@/components/install-guide"
import { SearchBar } from "@/components/search-bar"
import { skillUrl } from "@/lib/skill-url"
import { useI18n } from "@/lib/i18n/context"
import { getCategoryName } from "@/lib/i18n/category-name"
import type { Messages } from "@/lib/i18n/types"

const categoryIcons: Record<string, string> = {
  "data-ai": "🤖", development: "💻", tools: "🔧", "data-analysis": "📊",
  "content-media": "🎬", "testing-security": "🔒", business: "💼",
  research: "🔬", databases: "🗄️", blockchain: "⛓️", lifestyle: "🏠",
  documentation: "📄", productivity: "⚡",
}

interface CategoryData {
  id: string; name: string; slug: string; icon: string | null
  _count: { skills: number }
}

interface ScrapedSkillData {
  id: string; name: string; slug: string; description: string
  descriptionZh: string | null; author: string | null; version: string | null
  downloads: number; stars: number; ratingAvg: number
  githubStars: number | null; githubUrl: string | null
  category: { name: string; slug: string } | null
}

interface StackData {
  id: string; name: string; slug: string; description: string
  _count: { items: number }
}

interface HomeClientProps {
  categories: CategoryData[]
  featuredSkills: ScrapedSkillData[]
  hotSkills: ScrapedSkillData[]
  stacks: StackData[]
}

function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}万`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

function SkillCard({ skill }: { skill: ScrapedSkillData }) {
  const { locale, t } = useI18n()
  const desc = locale === "zh" ? (skill.descriptionZh || skill.description) : skill.description
  const author = skill.author?.replace(/^@/, "") || "unknown"
  return (
    <a href={skillUrl(skill.author, skill.slug)}
      className="rounded border border-border bg-card overflow-hidden hover:border-primary/50 transition-colors block">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/50">
        <span className="w-2.5 h-2.5 rounded-full bg-[#28c840] shrink-0" />
        <span className="font-mono text-sm text-foreground truncate">{skill.name}</span>
        {skill.version && <span className="font-mono text-xs text-muted-foreground">v{skill.version}</span>}
      </div>
      <div className="p-4 flex flex-col gap-2">
        <div className="text-xs text-muted-foreground font-mono">@{author}</div>
        <p className="text-sm text-foreground/80 line-clamp-2">{desc}</p>
        {skill.category && (
          <span className="inline-block w-fit px-2 py-0.5 rounded text-xs font-mono bg-primary/10 text-primary">
            {getCategoryName(t, skill.category.slug, skill.category.name)}
          </span>
        )}
        <div className="flex items-center gap-4 text-xs text-muted-foreground font-mono mt-1">
          <span>⬇ {formatNum(skill.downloads)}</span>
          {skill.githubStars != null && skill.githubStars > 0 && <span>⭐ {formatNum(skill.githubStars)}</span>}
          {skill.stars > 0 && !skill.githubStars && <span>⭐ {formatNum(skill.stars)}</span>}
        </div>
      </div>
    </a>
  )
}

export function HomeClient({ categories, featuredSkills, hotSkills, stacks }: HomeClientProps) {
  const { t } = useI18n()
  const heroCommands = getHeroCommands(t)

  return (
    <div className="min-h-screen">
      <section className="px-4 pt-12 pb-8">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-6">
          <div className="flex-1 w-full">
            <TerminalHero commands={heroCommands} />
          </div>
          <div className="w-full md:w-[480px] shrink-0">
            <InstallGuide />
          </div>
        </div>
      </section>
      <section className="px-4 pb-10 max-w-4xl mx-auto">
        <div className="flex flex-col sm:flex-row items-stretch gap-3">
          <div className="flex-1 min-w-0">
            <SearchBar onSearch={(q) => { window.location.href = `/search?q=${encodeURIComponent(q)}` }} />
          </div>
          <a
            href="/dashboard/skills/new"
            className="inline-flex h-11 items-center justify-center rounded border border-primary bg-primary/10 px-4 font-mono text-sm text-primary transition-colors hover:bg-primary/20 sm:w-auto"
          >
            发布 Skill
          </a>
        </div>
      </section>
      <div className="max-w-6xl mx-auto px-4 space-y-14 pb-20">

        {/* 精选推荐 */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-mono text-sm text-muted-foreground">
              {"// ─── " + t.home.featured + " ─────────────────────────────────"}
            </h2>
            <a href="/rankings?tab=featured" className="font-mono text-xs text-primary hover:underline">{t.common.more}</a>
          </div>
          {featuredSkills.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {featuredSkills.map((skill) => <SkillCard key={skill.id} skill={skill} />)}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground font-mono text-sm">
              <span className="text-primary">$</span> {t.home.featuredEmpty}
            </div>
          )}
        </section>

        {/* 热门分类 */}
        <section>
          <h2 className="font-mono text-sm text-muted-foreground mb-6">
            {"// ─── " + t.home.hotCategories + " ─────────────────────────────────"}
          </h2>
          {categories.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {categories.filter((c) => c._count.skills > 0).map((cat) => (
                <a key={cat.id} href={`/categories/${cat.slug}`}
                  className="group flex flex-col items-center gap-2 p-4 rounded border border-border bg-card hover:border-primary/50 hover:shadow-[0_0_15px_rgba(34,197,94,0.1)] transition-all">
                  <span className="text-2xl">{cat.icon || categoryIcons[cat.slug] || "📦"}</span>
                  <span className="text-sm font-medium text-foreground">{getCategoryName(t, cat.slug, cat.name)}</span>
                  <span className="text-xs text-muted-foreground font-mono">{formatNum(cat._count.skills)}</span>
                </a>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground font-mono text-sm">
              <span className="text-primary">$</span> {t.home.categoriesEmpty}
            </div>
          )}
        </section>

        {/* 热门下载 */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-mono text-sm text-muted-foreground">
              {"// ─── " + t.home.hotDownloads + " ─────────────────────────────────"}
            </h2>
            <a href="/rankings?tab=hot" className="font-mono text-xs text-primary hover:underline">{t.common.more}</a>
          </div>
          {hotSkills.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {hotSkills.map((skill) => <SkillCard key={skill.id} skill={skill} />)}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground font-mono text-sm">
              <span className="text-primary">$</span> {t.home.hotEmpty}
            </div>
          )}
        </section>

        {/* 推荐 Stacks */}
        {stacks.length > 0 && (
          <section>
            <h2 className="font-mono text-sm text-muted-foreground mb-6">
              {"// ─── " + t.home.recommendedStacks + " ─────────────────────────────"}
            </h2>
            <div className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4 snap-x">
              {stacks.map((stack) => (
                <a key={stack.id} href={`/stacks/${stack.id}`}
                  className="shrink-0 w-72 rounded border border-border bg-card p-4 hover:border-primary/50 transition-colors snap-start">
                  <div className="flex items-center gap-2 mb-2">
                    <span>📦</span>
                    <span className="font-mono text-sm text-foreground font-medium truncate">{stack.name}</span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-3">{stack.description}</p>
                  <div className="font-mono text-xs text-primary">{t.home.stackSkillCount.replace("{count}", String(stack._count.items))}</div>
                </a>
              ))}
            </div>
          </section>
        )}

      </div>
    </div>
  )
}

function getHeroCommands(t: Messages) {
  return [
    { text: t.hero.search, type: "command" as const },
    { text: t.hero.searching, type: "output" as const, delay: 400 },
    { text: t.hero.found, type: "success" as const, delay: 800 },
    { text: t.hero.install, type: "command" as const, delay: 600 },
    { text: t.hero.installed, type: "success" as const, delay: 500 },
  ]
}
