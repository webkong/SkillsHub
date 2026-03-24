import { loadConfig, saveConfig } from "../config"
import { fetchSkillInfo } from "../api"

export async function update(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error("用法: skillshub update <skill-name>")
    process.exit(1)
  }

  const config = loadConfig()

  if (!config.skills[name]) {
    console.error(`Error: ${name} 未安装，请先执行 install`)
    process.exit(1)
  }

  const currentVersion = config.skills[name].version
  console.log(`> 检查 ${name} 更新 (当前 ${currentVersion}) ...`)

  const info = await fetchSkillInfo(name)

  if (info.version === currentVersion) {
    console.log(`✓ ${name} 已是最新版本 ${currentVersion}`)
    return
  }

  config.skills[name] = {
    name: info.name,
    version: info.version,
    installedAt: new Date().toISOString(),
  }

  saveConfig(config)
  console.log(`✓ 已更新 ${name}: ${currentVersion} → ${info.version}`)
}
