import { loadConfig, saveConfig } from "../config"
import { fetchSkillInfo, fetchStackInfo } from "../api"

export async function installStack(args: string[]) {
  const slug = args[0]
  if (!slug) {
    console.error("Usage: skillshub install-stack <stack-slug>")
    process.exit(1)
  }

  console.log(`> Fetching stack "${slug}"...`)

  const stack = await fetchStackInfo(slug)
  console.log(`> Stack "${stack.name}" contains ${stack.items.length} skills`)

  const config = loadConfig()
  let installed = 0

  for (const item of stack.items) {
    if (config.skills[item.skillName]) {
      console.log(`  ⏭ ${item.skillName} already installed, skipping`)
      continue
    }

    console.log(`  > Installing ${item.skillName}@${item.version}...`)
    const info = await fetchSkillInfo(item.skillName, item.version)

    config.skills[item.skillName] = {
      name: info.name,
      version: info.version,
      installedAt: new Date().toISOString(),
    }
    installed++
  }

  saveConfig(config)
  console.log(`\n✓ Stack "${stack.name}" installed, ${installed} new skills added`)
}
