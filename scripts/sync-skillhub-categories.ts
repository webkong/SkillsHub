/**
 * 从 skillhub.club 的 GitHub awesome-skills README 解析分类数据
 * 匹配本地数据库中的 ScrapedSkill，补齐分类
 *
 * 用法: npx tsx scripts/sync-skillhub-categories.ts [--dry-run]
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

const README_URL =
  "https://raw.githubusercontent.com/keyuyuan/skillhub-awesome-skills/main/README.md"

// skillhub.club 分类 → 本地分类 slug 映射
const CATEGORY_MAP: Record<string, string> = {
  development: "development",
  productivity: "tools",
  devops: "devops",
  "meta skills": "tools",
  "ai-ml": "data-ai",
  integration: "tools",
  documentation: "documentation",
  communication: "business",
  safety: "testing-security",
  frontend: "development",
  planning: "business",
  qa: "testing-security",
  design: "content-media",
  security: "testing-security",
  testing: "testing-security",
  "code-review": "development",
  github: "devops",
  "data & analytics": "data-ai",
  strategy: "business",
  debugging: "development",
  performance: "development",
  maintenance: "devops",
  shipping: "devops",
  team: "business",
  setup: "devops",
  backend: "development",
  workflow: "tools",
  "github-integration": "devops",
  cloud: "devops",
  orchestration: "data-ai",
}

interface SkillEntry {
  name: string
  author: string
  category: string
}

function parseReadme(content: string): SkillEntry[] {
  const entries: SkillEntry[] = []
  let currentCategory = ""

  const lines = content.split("\n")

  for (const line of lines) {
    // 匹配分类标题: ## 💻 Development, ## 📦 productivity, ## 🧠 Meta Skills 等
    const catMatch = line.match(/^##\s+[^\s]+\s+(.+)$/i)
    if (catMatch) {
      const raw = catMatch[1].trim().toLowerCase()
      // 跳过非分类标题
      if (["about", "关于", "stats | 统计", "top skills | 热门技能", "how to use | 使用方法", "star history"].some(
        (s) => raw.includes(s.toLowerCase())
      )) {
        currentCategory = ""
        continue
      }
      currentCategory = raw
      continue
    }

    // 匹配 skill 行: | [name](url) | author | stars | desc |
    if (!currentCategory) continue
    const skillMatch = line.match(
      /\|\s*\[?\*?\*?([^\]|*]+)\*?\*?\]?\(?[^)]*\)?\s*\|\s*([^\s|]+)\s*\|/
    )
    if (skillMatch) {
      const name = skillMatch[1].trim()
      const author = skillMatch[2].trim().replace(/^@/, "")
      if (name && author && name !== "Skill" && author !== "Author") {
        entries.push({ name, author, category: currentCategory })
      }
    }
  }

  return entries
}

async function main() {
  const dryRun = process.argv.includes("--dry-run")
  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`)

  // 1. 下载并解析 README
  console.log(`\nFetching README from ${README_URL}...`)
  const res = await fetch(README_URL)
  if (!res.ok) {
    console.error(`Failed to fetch README: ${res.status}`)
    process.exit(1)
  }
  const content = await res.text()
  const entries = parseReadme(content)
  console.log(`Parsed ${entries.length} skill entries from README`)

  // 2. 获取本地分类
  const categories = await prisma.category.findMany({
    select: { id: true, slug: true },
  })
  const catMap = new Map(categories.map((c) => [c.slug, c.id]))

  // 3. 获取未分类的 skill
  const uncategorizedCat = categories.find((c) => c.slug === "uncategorized")
  const uncategorizedSkills = await prisma.scrapedSkill.findMany({
    where: uncategorizedCat
      ? { OR: [{ categoryId: null }, { categoryId: uncategorizedCat.id }] }
      : { categoryId: null },
    select: { id: true, name: true, slug: true, author: true },
  })

  console.log(`Uncategorized skills in DB: ${uncategorizedSkills.length}`)

  // 4. 建立匹配索引
  // 按 name (lowercase) 索引
  const nameIndex = new Map<string, typeof uncategorizedSkills[0][]>()
  for (const skill of uncategorizedSkills) {
    const key = skill.name.toLowerCase()
    if (!nameIndex.has(key)) nameIndex.set(key, [])
    nameIndex.get(key)!.push(skill)
  }
  // 按 slug 索引
  const slugIndex = new Map<string, typeof uncategorizedSkills[0]>()
  for (const skill of uncategorizedSkills) {
    slugIndex.set(skill.slug.toLowerCase(), skill)
  }

  // 5. 匹配并更新
  let matched = 0
  let unmatched = 0
  const updated = new Set<string>()
  const stats: Record<string, number> = {}

  for (const entry of entries) {
    const localCatSlug = CATEGORY_MAP[entry.category]
    if (!localCatSlug) continue
    const catId = catMap.get(localCatSlug)
    if (!catId) continue

    // 尝试匹配：name + author
    let skill: typeof uncategorizedSkills[0] | undefined

    // 1) 精确 name 匹配
    const candidates = nameIndex.get(entry.name.toLowerCase()) || []
    if (candidates.length === 1) {
      skill = candidates[0]
    } else if (candidates.length > 1) {
      // 多个同名，用 author 区分
      skill = candidates.find(
        (s) => s.author?.toLowerCase().replace(/^@/, "") === entry.author.toLowerCase()
      )
    }

    // 2) slug 包含 name
    if (!skill) {
      const nameSlug = entry.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
      for (const [slug, s] of slugIndex) {
        if (slug.includes(nameSlug) && !updated.has(s.id)) {
          skill = s
          break
        }
      }
    }

    if (skill && !updated.has(skill.id)) {
      updated.add(skill.id)
      matched++
      stats[localCatSlug] = (stats[localCatSlug] || 0) + 1

      if (!dryRun) {
        await prisma.scrapedSkill.update({
          where: { id: skill.id },
          data: { categoryId: catId },
        })
      }
    } else {
      unmatched++
    }
  }

  console.log(`\nResults:`)
  console.log(`  Matched: ${matched}`)
  console.log(`  Unmatched: ${unmatched}`)
  console.log(`\nCategory distribution:`)
  for (const [slug, count] of Object.entries(stats).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${slug}: ${count}`)
  }

  if (dryRun) {
    console.log(`\nDry run complete. Use without --dry-run to apply.`)
  } else {
    console.log(`\n✓ Done. ${matched} skills categorized.`)
  }
}

main()
  .catch((e) => {
    console.error("Error:", e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
