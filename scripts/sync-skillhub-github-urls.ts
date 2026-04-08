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

/**
 * 标准化 GitHub URL 为可直接访问的格式
 * 输入: https://github.com/owner/repo#skills~tmux
 * 输出: https://github.com/owner/repo/tree/main/skills/tmux
 *
 * 输入: https://github.com/owner/repo#src-gateway-methods
 * 输出: https://github.com/owner/repo/tree/main/src-gateway-methods
 *
 * 输入: https://github.com/owner/repo (无 fragment)
 * 输出: https://github.com/owner/repo
 */
function normalizeGithubUrl(raw: string): string {
  const cleaned = raw.replace(/[)}\]\\]+$/, "")
  const hashIdx = cleaned.indexOf("#")

  if (hashIdx === -1) return cleaned

  const repoUrl = cleaned.slice(0, hashIdx)
  const fragment = cleaned.slice(hashIdx + 1)

  // ~ 是目录分隔符，替换为 /
  let subPath = fragment.replace(/~/g, "/")
  // 去掉开头的 .（如 .agents-skills-xxx）
  subPath = subPath.replace(/^\./, "")

  if (!subPath) return repoUrl

  return `${repoUrl}/tree/main/${subPath}`
}

function parseGithubLink(html: string): string | null {
  const matches = html.match(/https:\/\/github\.com\/(?!keyuyuan\/)[^"'\s<>\\]+/gi)
  if (!matches) return null

  for (const raw of matches) {
    if (raw.includes("keyuyuan/")) continue
    if (raw.includes("/actions/")) continue

    const cleaned = raw.replace(/[)}\]\\]+$/, "")
    const segments = cleaned.replace("https://github.com/", "").split("/")
    if (segments.length < 2 || !segments[0] || !segments[1]) continue

    return normalizeGithubUrl(cleaned)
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
    const githubUrl = parseGithubLink(html)
    if (!githubUrl) return null

    // 验证 GitHub URL 是否可访问
    const valid = await verifyGithubUrl(githubUrl)
    return valid ? githubUrl : null
  } catch {
    return null
  }
}

/**
 * 验证 GitHub URL 是否可访问（HEAD 请求，不消耗 API 配额）
 */
async function verifyGithubUrl(url: string): Promise<boolean> {
  try {
    // 用 raw.githubusercontent.com 检测仓库是否存在（不消耗 API 配额）
    const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/)
    if (!m) return false
    const checkUrl = `https://raw.githubusercontent.com/${m[1]}/${m[2]}/HEAD/`
    const res = await fetch(checkUrl, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
    })
    // 404 = 仓库不存在，其他状态码（包括 403）认为存在
    return res.status !== 404
  } catch {
    return true // 网络错误时不拦截，保留 URL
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
