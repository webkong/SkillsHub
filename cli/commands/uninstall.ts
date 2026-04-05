import { loadConfig, saveConfig } from "../config"

export async function uninstall(args: string[]) {
  const name = args[0]
  if (!name) {
    console.error("Usage: skillshub uninstall <skill-name>")
    process.exit(1)
  }

  const config = loadConfig()

  if (!config.skills[name]) {
    console.error(`Error: ${name} is not installed`)
    process.exit(1)
  }

  delete config.skills[name]
  saveConfig(config)
  console.log(`✓ Uninstalled ${name}`)
}
