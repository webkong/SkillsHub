/**
 * 标准化所有 ScrapedSkill 的 githubUrl
 *
 * 清洗规则:
 *   1. # fragment → /tree/main/path（~ 替换为 /）
 *   2. 去掉尾部 .git
 *   3. 去掉尾部垃圾字符 ) } ] \
 *   4. 去掉 ?query 参数（如 ?branch=main）
 *   5. 去掉尾部斜杠
 *   6. 空字符串 → null
 *
 * 用法:
 *   npx tsx scripts/normalize-github-urls.ts           # 执行清洗
 *   npx tsx scripts/normalize-github-urls.ts --dry-run  # 预览不写入
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

function normalize(url: string): string | null {
  if (!url || !url.trim()) return null

  let result = url.trim()

  // 去掉尾部垃圾字符
  result = result.replace(/[)}\]\\]+$/, "")

  // 去掉尾部 .git
  result = result.replace(/\.git$/, "")

  // 去掉 ? 查询参数
  const qIdx = result.indexOf("?")
  if (qIdx !== -1) result = result.slice(0, qIdx)

  // 处理 # fragment → /tree/main/path
  const hashIdx = result.indexOf("#")
  if (hashIdx !== -1) {
    const repoUrl = result.slice(0, hashIdx)
    const fragment = result.slice(hashIdx + 1)
    let subPath = fragment.replace(/~/g, "/")
    subPath = subPath.replace(/^\./, "")
    result = subPath ? `${repoUrl}/tree/main/${subPath}` : repoUrl
  }

  // 去掉尾部斜杠
  result = result.replace(/\/+$/, "")

  // 验证基本格式
  if (!result.startsWith("https://github.com/")) return null

  return result
}

async function main() {
  const dryRun = process.argv.includes("--dry-run")
  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`)

  const skills = await prisma.scrapedSkill.findMany({
    where: { githubUrl: { not: null } },
    select: { id: true, githubUrl: true },
  })

  console.log(`Total skills with githubUrl: ${skills.length}`)

  let updated = 0
  let nullified = 0
  let unchanged = 0

  for (const skill of skills) {
    const normalized = normalize(skill.githubUrl!)

    if (normalized === skill.githubUrl) {
      unchanged++
      continue
    }

    if (dryRun && updated < 10) {
      console.log(`  ${skill.githubUrl}`)
      console.log(`  → ${normalized ?? "(null)"}`)
    }

    if (!dryRun) {
      await prisma.scrapedSkill.update({
        where: { id: skill.id },
        data: { githubUrl: normalized },
      })
    }

    if (normalized === null) nullified++
    else updated++
  }

  console.log(`\nResults:`)
  console.log(`  Updated: ${updated}`)
  console.log(`  Nullified: ${nullified}`)
  console.log(`  Unchanged: ${unchanged}`)

  if (dryRun) console.log("\nDry run. Use without --dry-run to apply.")
  else console.log("\nDone.")
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
