import { loadConfig } from "../config"

export async function list(_args: string[]) {
  const config = loadConfig()
  const skills = Object.values(config.skills)

  if (skills.length === 0) {
    console.log("No skills installed")
    return
  }

  console.log(`${skills.length} skill(s) installed:\n`)
  for (const skill of skills) {
    console.log(`  ${skill.name}@${skill.version}  (${skill.installedAt})`)
  }
}
