"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

type AgentType = "CLAUDE" | "CODEX" | "GEMINI" | "COPILOT" | "CUSTOM"

const agentLabels: Record<AgentType, string> = {
  CLAUDE: "Claude",
  CODEX: "Codex",
  GEMINI: "Gemini",
  COPILOT: "Copilot",
  CUSTOM: "Custom",
}

function getInstallCommand(skillName: string, agent: AgentType): string {
  return `skillshub install ${skillName} --agent ${agent.toLowerCase()}`
}

export function InstallTabs({
  skillName,
  agents,
}: {
  skillName: string
  agents: AgentType[]
}) {
  const [active, setActive] = useState<AgentType>(agents[0])
  const [copied, setCopied] = useState(false)

  const command = getInstallCommand(skillName, active)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(command)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div>
      {/* Agent Tabs */}
      <div className="flex gap-1 mb-3">
        {agents.map((agent) => (
          <button
            key={agent}
            onClick={() => setActive(agent)}
            className={cn(
              "rounded px-3 py-1.5 font-mono text-xs transition-colors",
              active === agent
                ? "bg-primary text-primary-foreground"
                : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {agentLabels[agent]}
          </button>
        ))}
      </div>

      {/* Command */}
      <div className="flex items-center gap-2 rounded border border-border bg-muted/30 px-4 py-3">
        <code className="flex-1 font-mono text-sm text-foreground/90">
          <span className="text-primary">$</span> {command}
        </code>
        <button
          onClick={handleCopy}
          className="shrink-0 rounded px-3 py-1 text-xs font-mono border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
        >
          {copied ? "已复制 ✓" : "复制"}
        </button>
      </div>
    </div>
  )
}
