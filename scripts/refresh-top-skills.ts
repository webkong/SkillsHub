/**
 * 刷新下载榜 Top N 的 SkillContent（目录结构 + SKILL.md）
 *
 * 用法:
 *   npx tsx scripts/refresh-top-skills.ts              # 默认 Top 100
 *   npx tsx scripts/refresh-top-skills.ts --limit 50   # Top 50
 *   npx tsx scripts/refresh-top-skills.ts --dry-run    # 预览不写入
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

const GITHUB_API = "https://api.github.com"
const RAW_BASE = "https://raw.githubusercontent.com"
const DELAY_MS = 300

const TOKEN = (process.env.GITHUB_TOKENS || process.env.GITHUB_TOKEN || "")
  .split(",")[0]?.trim() || ""

interface FileNode {
  name: string
  type: "file" | "dir"
  size?: number
  children?: FileNode[]
}

interface GithubContent {
  name: string
  type: "file" | "dir"
  size: number
  path: string
}

function parseGithubUrl(url: string) {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/)
  if (!m) return null
  const owner = m[1]
  const repo = m[2].replace(/\.git$/, "")
  const treePath = url.match(/\/tree\/(?:main|master)\/(.+)$/)
  const subPath = treePath ? treePath[1] : ""
  return { owner, repo, subPath }
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { "User-Agent": "SkillsHub", Accept: "application/vnd.github.v3+json" }
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`
  return h
}

async function fetchFileTree(owner: string, repo: string, subPath: string): Promise<FileNode[]> {
  const url = subPath
    ? `${GITHUB_API}/repos/${owner}/${repo}/contents/${subPath}`
    : `${GITHUB_API}/repos/${owner}/${repo}/contents`
  const res = await fetch(url, { headers: headers() })
  if (!res.ok) return []
  const items: GithubContent[] = await res.json()

  const nodes: FileNode[] = []
  for (const item of items) {
    if (item.type === "dir") {
      const subRes = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${item.path}`, { headers: headers() })
      let children: FileNode[] = []
      if (subRes.ok) {
        const subItems: GithubContent[] = await subRes.json()
        children = subItems.map((s) => ({ name: s.name, type: s.type, size: s.size }))
      }
      nodes.push({ name: item.name, type: "dir", children })
    } else {
      nodes.push({ name: item.name, type: "file", size: item.size })
    }
  }
  return nodes
}

async function fetchSkillMd(owner: string, repo: string, subPath: string): Promise<string | null> {
  const base = subPath ? `${subPath}/` : ""
  for (const file of [`${base}SKILL.md`, `${base}skill.md`]) {
    for (const branch of ["main", "master"]) {
      const res = await fetch(`${RAW_BASE}/${owner}/${repo}/${branch}/${file}`)
      if (res.ok) return res.text()
    }
  }
  return null
}

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes("--dry-run")
  const limitIdx = args.indexOf("--limit")
  const limit = limitIdx !== -1 ? parseInt(args[limitIdx + 1], 10) : 100

  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`)
  console.log(`Limit: Top ${limit} by downloads`)
  console.log(`Token: ${TOKEN ? "configured" : "NOT SET (will hit rate limit fast)"}`)
  console.log()

  const skills = await prisma.scrapedSkill.findMany({
    where: { githubUrl: { not: null }, isPublished: true },
    orderBy: { downloads: "desc" },
    take: limit,
    select: { id: true, name: true, slug: true, githubUrl: true, downloads: true },
  })

  console.log(`Found ${skills.length} skills to refresh`)
  console.log()

  let updated = 0
  let skipped = 0
  let failed = 0

  for (let i = 0; i < skills.length; i++) {
    const skill = skills[i]
    const parsed = parseGithubUrl(skill.githubUrl!)
    if (!parsed) {
      skipped++
      continue
    }

    process.stdout.write(`[${i + 1}/${skills.length}] ${skill.name} ... `)

    try {
      const [fileTree, skillMd] = await Promise.all([
        fetchFileTree(parsed.owner, parsed.repo, parsed.subPath),
        fetchSkillMd(parsed.owner, parsed.repo, parsed.subPath),
      ])

      if (!skillMd && fileTree.length === 0) {
        console.log("empty (no content)")
        skipped++
      } else if (dryRun) {
        console.log(`ok (md: ${skillMd ? "yes" : "no"}, files: ${fileTree.length})`)
        updated++
      } else {
        await prisma.skillContent.upsert({
          where: { scrapedSkillId: skill.id },
          update: {
            skillMdContent: skillMd,
            fileTree: fileTree.length > 0 ? JSON.parse(JSON.stringify(fileTree)) : undefined,
            fetchedAt: new Date(),
          },
          create: {
            scrapedSkillId: skill.id,
            skillMdContent: skillMd,
            fileTree: fileTree.length > 0 ? JSON.parse(JSON.stringify(fileTree)) : undefined,
          },
        })
        await prisma.scrapedSkill.update({
          where: { id: skill.id },
          data: { githubSyncedAt: new Date() },
        })
        console.log(`ok (md: ${skillMd ? "yes" : "no"}, files: ${fileTree.length})`)
        updated++
      }
    } catch (err) {
      console.log(`failed: ${err instanceof Error ? err.message : err}`)
      failed++
    }

    await new Promise((r) => setTimeout(r, DELAY_MS))
  }

  console.log()
  console.log(`Done: ${updated} updated, ${skipped} skipped, ${failed} failed`)
  if (dryRun) console.log("Dry run. Use without --dry-run to apply.")
}

main()
  .catch((e) => { console.error("Error:", e); process.exit(1) })
  .finally(() => prisma.$disconnect())
