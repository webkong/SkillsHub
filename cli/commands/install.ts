import { loadConfig, saveConfig } from "../config"
import { fetchSkillInfo } from "../api"

export async function install(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error("用法: skillshub install <skill-name> [--version <ver>]")
    process.exit(1)
  }

  const versionIdx = args.indexOf("--version")
  const version = versionIdx !== -1 ? args[versionIdx + 1] : undefined

  console.log(`> 正在获取 ${name}${version ? `@${version}` : ""} ...`)

  const info = await fetchSkillInfo(name, version)
  const config = loadConfig()

  config.skills[name] = {
    name: info.name,
    version: info.version,
    installedAt: new Date().toISOString(),
  }

  saveConfig(config)
  console.log(`✓ 安装成功 ${info.name}@${info.version}`)
}
