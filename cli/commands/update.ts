import { loadConfig, saveConfig } from "../config"
import { fetchSkillInfo } from "../api"

export async function update(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error("Usage: skillshub update <skill-name>")
    process.exit(1)
  }

  const config = loadConfig()

  if (!config.skills[name]) {
    console.error(`Error: ${name} is not installed, please install first`)
    process.exit(1)
  }

  const currentVersion = config.skills[name].version
  console.log(`> Checking updates for ${name} (current: ${currentVersion})...`)

  const info = await fetchSkillInfo(name)

  if (info.version === currentVersion) {
    console.log(`✓ ${name} is already up to date (${currentVersion})`)
    return
  }

  config.skills[name] = {
    name: info.name,
    version: info.version,
    installedAt: new Date().toISOString(),
  }

  saveConfig(config)
  console.log(`✓ Updated ${name}: ${currentVersion} → ${info.version}`)
}
