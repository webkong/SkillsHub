import { loadConfig, saveConfig } from "../config"

export async function uninstall(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error("用法: skillshub uninstall <skill-name>")
    process.exit(1)
  }

  const config = loadConfig()

  if (!config.skills[name]) {
    console.error(`Error: ${name} 未安装`)
    process.exit(1)
  }

  delete config.skills[name]
  saveConfig(config)
  console.log(`✓ 已卸载 ${name}`)
}
