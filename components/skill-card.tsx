"use client"

import { cn } from "@/lib/utils"
import { useState } from "react"
import { useI18n } from "@/lib/i18n/context"

type AgentType = "CLAUDE" | "CODEX" | "GEMINI" | "COPILOT" | "CUSTOM"

interface SkillCardProps {
  skill: {
    id: string
    name: string
    version: string
    author: string
    description: string
    downloads: number
    rating: number
    ratingCount: number
    securityStatus: "passed" | "failed" | "pending"
    supportedAgents: AgentType[]
    installCommand: string
  }
  variant?: "grid" | "list"
}

const agentColors: Record<AgentType, string> = {
  CLAUDE: "bg-accent/20 text-accent",
  CODEX: "bg-primary/20 text-primary",
  GEMINI: "bg-secondary/20 text-secondary",
  COPILOT: "bg-blue-500/20 text-blue-400",
  CUSTOM: "bg-muted text-muted-foreground",
}

const securityMap = {
  passed: { icon: "✓", className: "text-primary" },
  failed: { icon: "✗", className: "text-destructive" },
  pending: { icon: "…", className: "text-muted-foreground" },
}

function formatDownloads(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

export function SkillCard({ skill, variant = "grid" }: SkillCardProps) {
  const [copied, setCopied] = useState(false)
  const { t } = useI18n()
  const sec = securityMap[skill.securityStatus]

  const handleCopy = async () => {
    await navigator.clipboard.writeText(skill.installCommand)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const isList = variant === "list"

  return (
    <div
      className={cn(
        "rounded border border-border bg-card overflow-hidden hover:border-primary/50 transition-colors",
        isList && "flex"
      )}
    >
      {/* 标题栏 */}
      <div
        className={cn(
          "flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/50",
          isList && "border-b-0 border-r min-w-[240px] flex-col items-start justify-center"
        )}
      >
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#28c840] shrink-0" />
          <span className="font-mono text-sm text-foreground truncate">{skill.name}</span>
        </div>
        <span className="font-mono text-xs text-muted-foreground">v{skill.version}</span>
      </div>

      {/* 内容区 */}
      <div className={cn("p-4 flex flex-col gap-3", isList && "flex-1")}>
        <div className="text-xs text-muted-foreground font-mono">@{skill.author}</div>

        <p className="text-sm text-foreground/80 line-clamp-2">{skill.description}</p>

        {/* Agent 标签 */}
        <div className="flex flex-wrap gap-1.5">
          {skill.supportedAgents.length > 0 ? (
            skill.supportedAgents.map((agent) => (
              <span
                key={agent}
                className={cn(
                  "px-2 py-0.5 rounded text-xs font-mono",
                  agentColors[agent]
                )}
              >
                {agent.charAt(0) + agent.slice(1).toLowerCase()}
              </span>
            ))
          ) : (
            <span className="px-2 py-0.5 rounded text-xs font-mono bg-muted text-muted-foreground">
              Universal
            </span>
          )}
        </div>

        {/* 统计信息 */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground font-mono">
          <span>⬇ {formatDownloads(skill.downloads)}</span>
          <span>⭐ {skill.rating.toFixed(1)} ({skill.ratingCount})</span>
          <span className={sec.className}>🛡️ {sec.icon}</span>
        </div>

        {/* 安装命令 */}
        <button
          onClick={handleCopy}
          className="w-full text-left px-3 py-1.5 rounded bg-muted/50 border border-border hover:border-primary/50 transition-colors cursor-pointer group"
        >
          <span className="font-mono text-xs text-muted-foreground">
            <span className="text-primary">$</span>{" "}
            {copied ? t.skillCard.copied : skill.installCommand}
          </span>
        </button>
      </div>
    </div>
  )
}
