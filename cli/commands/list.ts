import { loadConfig } from "../config"

export async function list(_args: string[]) {
  const config = loadConfig()
  const skills = Object.values(config.skills)

  if (skills.length === 0) {
    console.log("暂无已安装的 Skill")
    return
  }

  console.log(`已安装 ${skills.length} 个 Skill:\n`)
  for (const skill of skills) {
    console.log(`  ${skill.name}@${skill.version}  (${skill.installedAt})`)
  }
}
