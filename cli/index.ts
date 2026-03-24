#!/usr/bin/env node

import { install } from "./commands/install"
import { uninstall } from "./commands/uninstall"
import { update } from "./commands/update"
import { list } from "./commands/list"
import { installStack } from "./commands/install-stack"

const [, , command, ...args] = process.argv

const commands: Record<string, (args: string[]) => Promise<void>> = {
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
  skillshub install <skill-name> [--version <ver>] [--agent <agent>]
  skillshub uninstall <skill-name>
  skillshub update <skill-name>
  skillshub list
  skillshub install-stack <stack-slug>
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
