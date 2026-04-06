/**
 * 从 skillhub.club 详情页提取 GitHub 链接，批量更新 ScrapedSkill.githubUrl
 *
 * 详情页 HTML 中包含: https://github.com/{owner}/{repo}#{fragment}
 * fragment 中 ~ 替换为 / 就是 skill 在仓库中的路径
 * 最终 githubUrl: https://github.com/{owner}/{repo}/tree/main/{skillPath}
 *
 * 用法: npx tsx scripts/sync-skillhub-github-urls.ts [--dry-run] [--limit 100] [--concurrency 10]
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()
const DELAY_MS = 100

function parseGithubLink(html: string): string | null {
  const matches = html.match(/https:\/\/github\.com\/(?!keyuyuan\/)[^"'\s<>\\]+/gi)
  if (!matches) return null

  for (const raw of matches) {
    if (raw.includes("keyuyuan/")) continue
    if (raw.includes("/actions/")) continue

    const cleaned = raw.replace(/[)}\]\\]+$/, "")
    // 提取 owner/repo：去掉 https://github.com/ 后取前两段
    const pathPart = cleaned.replace("https://github.com/", "")
    const segments = pathPart.split("/")
    if (segments.length < 2 || !segments[0] || !segments[1]) continue

    // 有效的 owner/repo
    return cleaned
  }

  return null
}

async function fetchGithubUrl(skillhubSlug: string): Promise<string | null> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)
    const url = `https://www.skillhub.club/skills/${skillhubSlug}`
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
      redirect: "follow",
      signal: controller.signal,
    })
    clearTimeout(timeout)
    if (!res.ok) return null
    const html = await res.text()
    return parseGithubLink(html)
  } catch {
    return null
  }
}

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes("--dry-run")
  const limitIdx = args.indexOf("--limit")
  const limit = limitIdx !== -1 ? parseInt(args[limitIdx + 1], 10) : 0
  const concIdx = args.indexOf("--concurrency")
  const concurrency = concIdx !== -1 ? parseInt(args[concIdx + 1], 10) : 10

  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}, Concurrency: ${concurrency}`)

  // 建立 skillId → sourceUrl 映射（通过 rawDataId 直接关联）
  const skillsWithRaw = await prisma.scrapedSkill.findMany({
    where: {
      source: "SKILLHUB_CLUB",
      OR: [{ githubUrl: null }, { githubUrl: "" }],
      rawDataId: { not: null },
    },
    select: { id: true, slug: true, name: true, rawDataId: true },
    ...(limit > 0 ? { take: limit } : {}),
  })

  // 批量查 rawData 的 sourceUrl
  const rawDataIds = skillsWithRaw.map((s) => s.rawDataId!).filter(Boolean)
  const rawRecords = await prisma.rawSkillData.findMany({
    where: { id: { in: rawDataIds } },
    select: { id: true, sourceUrl: true },
  })
  const rawUrlMap = new Map(rawRecords.map((r) => [r.id, r.sourceUrl]))

  const skills = skillsWithRaw.map((s) => ({
    ...s,
    skillhubSlug: rawUrlMap.get(s.rawDataId!)?.replace("https://www.skillhub.club/skills/", "") || null,
  }))

  console.log(`Skills to process: ${skills.length}`)
  if (skills.length === 0) return

  let updated = 0
  let failed = 0
  const queue = [...skills]

  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length > 0) {
      const skill = queue.shift()
      if (!skill) break

      const skillhubSlug = skill.skillhubSlug

      if (!skillhubSlug) {
        if (failed < 3) console.log(`  [debug] no sourceUrl for skill ${skill.id} ${skill.name}`)
        failed++
        continue
      }

      const githubUrl = await fetchGithubUrl(skillhubSlug)

      if (!githubUrl && failed < 5) {
        console.log(`  [fail] ${skillhubSlug}`)
      }

      if (githubUrl) {
        if (dryRun && updated < 5) {
          console.log(`  [sample] ${skill.name} → ${githubUrl}`)
        }
        if (!dryRun) {
          await prisma.scrapedSkill.update({
            where: { id: skill.id },
            data: { githubUrl },
          })
        }
        updated++
      } else {
        failed++
      }

      if ((updated + failed) % 100 === 0) {
        console.log(`  Progress: ${updated + failed}/${skills.length} (${updated} ok, ${failed} fail)`)
      }

      await new Promise((r) => setTimeout(r, DELAY_MS))
    }
  })

  await Promise.all(workers)

  console.log(`\nResults: ${updated} updated, ${failed} failed`)
  if (dryRun) console.log("Dry run. Use without --dry-run to apply.")
  else console.log("✓ Done.")
}

main()
  .catch((e) => { console.error("Error:", e); process.exit(1) })
  .finally(() => prisma.$disconnect())
