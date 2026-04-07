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
sklhub - AI Agent Skills Marketplace CLI

Usage:
  sklhub add <author/skill> --agent <agent>       Install skill to specified agent
  sklhub install <author/skill> --agent <agent>   Install skill (alias for add)
  sklhub uninstall <author/skill>                 Uninstall skill
  sklhub update <author/skill> --agent <agent>    Update skill
  sklhub list                                     List installed skills
  sklhub install-stack <stack-slug>               Install skill stack

Supported agents:
  claude, codex, gemini, opencode, openclaw, copilot,
  cursor, windsurf, cline, roo, kiro, junie, augment, warp, goose

Examples:
  sklhub add pskoett/self-improving-agent --agent claude
  sklhub add steipete/github --agent kiro
`)
    return
  }

  const handler = commands[command]
  if (!handler) {
    console.error(`Error: Unknown command "${command}"`)
    process.exit(1)
  }

  try {
    await handler(args)
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : "Unknown error"}`)
    console.error("Use --retry to retry")
    process.exit(1)
  }
}

main()
