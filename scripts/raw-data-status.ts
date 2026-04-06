import { PrismaClient } from "@prisma/client"

const p = new PrismaClient()

async function main() {
  const total = await p.rawSkillData.count()

  const bySource = await p.rawSkillData.groupBy({
    by: ["source"],
    _count: true,
    orderBy: { _count: { source: "desc" } },
  })

  const byStatus = await p.rawSkillData.groupBy({
    by: ["status"],
    _count: true,
    orderBy: { _count: { status: "desc" } },
  })

  const withSkillId = await p.rawSkillData.count({ where: { skillId: { not: null } } })
  const noSkillId = await p.rawSkillData.count({ where: { skillId: null } })

  const sizeEstimate = await p.$queryRaw<{ size: string }[]>`
    SELECT pg_size_pretty(pg_total_relation_size('"RawSkillData"')) as size
  `

  console.log("=== RawSkillData Overview ===")
  console.log("Total:", total)
  console.log("Linked to ScrapedSkill:", withSkillId)
  console.log("Orphaned (no skillId):", noSkillId)
  console.log("Table size:", sizeEstimate[0].size)
  console.log()
  console.log("=== By Source ===")
  for (const s of bySource) console.log(" ", s.source, ":", s._count)
  console.log()
  console.log("=== By Status ===")
  for (const s of byStatus) console.log(" ", s.status ?? "(null)", ":", s._count)
}

main()
  .catch(console.error)
  .finally(() => p.$disconnect())
