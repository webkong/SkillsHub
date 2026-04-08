/**
 * 修正 CLAWHUB 来源的 githubUrl
 * 旧格式: https://github.com/{owner}/{slug}
 * 新格式: https://github.com/openclaw/skills/tree/main/skills/{owner}/{slug}
 *
 * 用法:
 *   npx tsx scripts/fix-clawhub-github-urls.ts           # 执行
 *   npx tsx scripts/fix-clawhub-github-urls.ts --dry-run  # 预览
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()
const MONOREPO = "https://github.com/openclaw/skills/tree/main/skills"

async function main() {
  const dryRun = process.argv.includes("--dry-run")
  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`)

  const skills = await prisma.scrapedSkill.findMany({
    where: {
      source: "CLAWHUB",
      githubUrl: { not: null },
      NOT: { githubUrl: { contains: "openclaw/skills" } },
    },
    select: { id: true, name: true, githubUrl: true, author: true },
  })

  console.log(`Found ${skills.length} CLAWHUB skills with old githubUrl format\n`)

  let updated = 0

  for (const skill of skills) {
    const old = skill.githubUrl!
    // 从旧 URL 提取 owner/slug: https://github.com/{owner}/{slug}
    const m = old.match(/github\.com\/([^/]+)\/([^/#?]+)/)
    if (!m) continue

    const [, owner, slug] = m
    const newUrl = `${MONOREPO}/${owner}/${slug}`

    if (dryRun && updated < 10) {
      console.log(`  ${old}`)
      console.log(`  → ${newUrl}\n`)
    }

    if (!dryRun) {
      await prisma.scrapedSkill.update({
        where: { id: skill.id },
        data: { githubUrl: newUrl },
      })
    }
    updated++
  }

  console.log(`\nUpdated: ${updated}`)
  if (dryRun) console.log("Dry run. Use without --dry-run to apply.")
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
