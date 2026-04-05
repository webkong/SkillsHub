#!/usr/bin/env node

import { install } from "./commands/install"
import { uninstall } from "./commands/uninstall"
import { update } from "./commands/update"
import { list } from "./commands/list"
import { installStack } from "./commands/install-stack"

const [, , command, ...args] = process.argv

const commands: Record<string, (args: string[]) => Promise<void>> = {
  add: install,
  install,
  uninstall,
  update,
  list,
  "install-stack": installStack,
}

async function main() {
  if (!command || command === "--help") {
    console.log(`
skillshub CLI - AI Agent Skills 市场命令行工具

用法:
  skillshub add <author/skill> --agent <agent>       安装 skill 到指定 agent
  skillshub add <author/skill> --agent <agent>   安装 skill (add 的别名)
  skillshub uninstall <author/skill>                 卸载 skill
  skillshub update <author/skill> --agent <agent>    更新 skill
  skillshub list                                     列出已安装的 skill
  skillshub add-stack <stack-slug>               安装 skill stack

支持的 agent:
  claude, codex, gemini, opencode, openclaw, copilot,
  cursor, windsurf, cline, roo, kiro, junie, augment, warp, goose

示例:
  skillshub add pskoett/self-improving-agent --agent claude
  skillshub add steipete/github --agent kiro
`)
    return
  }

  const handler = commands[command]
  if (!handler) {
    console.error(`Error: 未知命令 "${command}"`)
    process.exit(1)
  }

  try {
    await handler(args)
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : "未知错误"}`)
    console.error("使用 --retry 重试")
    process.exit(1)
  }
}

main()
