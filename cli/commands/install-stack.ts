import { loadConfig, saveConfig } from "../config"
import { fetchSkillInfo, fetchStackInfo } from "../api"

export async function installStack(args: string[]) {
  const slug = args[0]
  if (!slug) {
    console.error("用法: skillshub install-stack <stack-slug>")
    process.exit(1)
  }

  console.log(`> 正在获取 Stack "${slug}" ...`)

  const stack = await fetchStackInfo(slug)
  console.log(`> Stack "${stack.name}" 包含 ${stack.items.length} 个 Skill`)

  const config = loadConfig()
  let installed = 0

  for (const item of stack.items) {
    if (config.skills[item.skillName]) {
      console.log(`  ⏭ ${item.skillName} 已安装，跳过`)
      continue
    }

    console.log(`  > 安装 ${item.skillName}@${item.version} ...`)
    const info = await fetchSkillInfo(item.skillName, item.version)

    config.skills[item.skillName] = {
      name: info.name,
      version: info.version,
      installedAt: new Date().toISOString(),
    }
    installed++
  }

  saveConfig(config)
  console.log(`\n✓ Stack "${stack.name}" 安装完成，新安装 ${installed} 个 Skill`)
}
