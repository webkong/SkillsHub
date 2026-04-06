/**
 * 自动为未分类的 ScrapedSkill 分配分类
 * 基于 name、description、githubTopics 关键词匹配
 *
 * 用法: npx tsx scripts/auto-categorize.ts [--dry-run]
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

// 分类关键词规则：slug → 关键词列表（匹配 name/description/topics 中任一）
const CATEGORY_RULES: Record<string, string[]> = {
  development: [
    "code", "coding", "developer", "programming", "refactor", "debug",
    "debugging", "software", "engineer", "sdk", "api", "cli", "terminal",
    "shell", "bash", "git", "github", "repo", "repository", "build",
    "compiler", "linter", "lint", "formatter", "ide", "editor",
    "vscode", "neovim", "vim", "emacs", "cursor", "copilot",
    "mcp", "agent", "skill", "prompt", "llm", "claude", "openai",
    "gemini", "gpt", "ai-coding", "code-review", "code-quality",
  ],
  "data-ai": [
    "machine-learning", "ml", "deep-learning", "neural", "model",
    "training", "inference", "nlp", "natural-language", "embedding",
    "vector", "rag", "langchain", "llama", "transformer", "pytorch",
    "tensorflow", "huggingface", "dataset", "ai", "artificial-intelligence",
    "chatbot", "conversational", "generative",
  ],
  devops: [
    "docker", "kubernetes", "k8s", "ci", "cd", "cicd", "pipeline",
    "deploy", "deployment", "infrastructure", "terraform", "ansible",
    "helm", "nginx", "aws", "gcp", "azure", "cloud", "serverless",
    "lambda", "container", "monitoring", "grafana", "prometheus",
    "jenkins", "github-actions", "gitlab-ci",
  ],
  "testing-security": [
    "test", "testing", "unit-test", "e2e", "cypress", "playwright",
    "jest", "vitest", "mocha", "security", "vulnerability", "audit",
    "penetration", "pentest", "owasp", "encryption", "auth",
    "authentication", "authorization", "oauth", "jwt", "ssl", "tls",
    "firewall", "scan", "scanner",
  ],
  documentation: [
    "docs", "documentation", "readme", "wiki", "markdown", "mdx",
    "docusaurus", "sphinx", "javadoc", "jsdoc", "typedoc", "swagger",
    "openapi", "api-docs", "changelog", "writing-docs", "technical-writing",
  ],
  tools: [
    "tool", "utility", "helper", "automation", "automate", "script",
    "scraper", "crawler", "parser", "converter", "generator",
    "template", "boilerplate", "scaffold", "workflow", "productivity",
    "efficiency", "time-saving",
  ],
  "content-media": [
    "content", "media", "video", "audio", "image", "photo", "music",
    "podcast", "youtube", "tiktok", "instagram", "social-media",
    "blog", "writing", "copywriting", "seo", "marketing",
    "design", "figma", "sketch", "ui", "ux", "css", "tailwind",
    "animation", "svg", "icon", "font", "typography",
  ],
  business: [
    "business", "enterprise", "crm", "erp", "sales", "marketing",
    "analytics", "dashboard", "report", "finance", "accounting",
    "invoice", "payment", "stripe", "shopify", "ecommerce",
    "email", "notification", "slack", "teams", "communication",
    "project-management", "jira", "trello", "asana",
  ],
  research: [
    "research", "paper", "academic", "science", "arxiv", "scholar",
    "citation", "bibliography", "latex", "bibtex", "experiment",
    "analysis", "statistics", "survey",
  ],
  databases: [
    "database", "sql", "nosql", "postgres", "postgresql", "mysql",
    "mongodb", "redis", "elasticsearch", "sqlite", "prisma",
    "drizzle", "typeorm", "sequelize", "migration", "schema",
    "query", "orm",
  ],
}

function matchCategory(
  name: string,
  description: string,
  topics: string[]
): string | null {
  const text = [name, description, ...topics]
    .join(" ")
    .toLowerCase()

  let bestMatch: string | null = null
  let bestScore = 0

  for (const [slug, keywords] of Object.entries(CATEGORY_RULES)) {
    let score = 0
    for (const kw of keywords) {
      // 完整词匹配（topics 中）或文本包含
      if (topics.some((t) => t.toLowerCase() === kw)) {
        score += 3 // topics 精确匹配权重高
      } else if (text.includes(kw)) {
        score += 1
      }
    }
    if (score > bestScore) {
      bestScore = score
      bestMatch = slug
    }
  }

  // 至少需要 2 分才算匹配
  return bestScore >= 2 ? bestMatch : null
}

async function main() {
  const dryRun = process.argv.includes("--dry-run")

  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`)
  console.log()

  // 获取所有分类
  const categories = await prisma.category.findMany({
    select: { id: true, slug: true, name: true },
  })
  const catMap = new Map(categories.map((c) => [c.slug, c.id]))

  console.log(`Categories in DB: ${categories.map((c) => c.slug).join(", ")}`)
  console.log()

  // 获取未分类的 skill（categoryId 为 null 或 uncategorized）
  const uncategorizedCat = categories.find((c) => c.slug === "uncategorized")
  const whereClause = uncategorizedCat
    ? { OR: [{ categoryId: null }, { categoryId: uncategorizedCat.id }] }
    : { categoryId: null }

  const skills = await prisma.scrapedSkill.findMany({
    where: whereClause,
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      githubTopics: true,
      githubDescription: true,
    },
  })

  console.log(`Uncategorized skills: ${skills.length}`)
  console.log()

  let matched = 0
  let unmatched = 0
  const stats: Record<string, number> = {}

  for (const skill of skills) {
    const desc = [skill.description, skill.githubDescription || ""].join(" ")
    const category = matchCategory(skill.name, desc, skill.githubTopics)

    if (category && catMap.has(category)) {
      matched++
      stats[category] = (stats[category] || 0) + 1

      if (!dryRun) {
        await prisma.scrapedSkill.update({
          where: { id: skill.id },
          data: { categoryId: catMap.get(category)! },
        })
      }
    } else {
      unmatched++
    }
  }

  console.log(`Results:`)
  console.log(`  Matched: ${matched}`)
  console.log(`  Unmatched: ${unmatched}`)
  console.log()
  console.log(`Category distribution:`)
  for (const [slug, count] of Object.entries(stats).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${slug}: ${count}`)
  }

  if (dryRun) {
    console.log(`\nThis was a dry run. Use without --dry-run to apply changes.`)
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
