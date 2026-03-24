import { prisma } from "@/lib/db"
import { notFound } from "next/navigation"
import { TerminalWindow } from "@/components/terminal/terminal-window"
import { InstallTabs } from "./skill-detail-client"

export const dynamic = "force-dynamic"

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params
  const skill = await prisma.skill.findUnique({
    where: { id },
    select: { name: true, description: true },
  })
  if (!skill) return { title: "Skill 未找到 - SkillsHub" }
  return {
    title: `${skill.name} - SkillsHub`,
    description: skill.description,
  }
}

const riskLevelMap = {
  LOW: { label: "低", className: "text-primary" },
  MEDIUM: { label: "中", className: "text-yellow-400" },
  HIGH: { label: "高", className: "text-destructive" },
} as const

const agentLabels: Record<string, string> = {
  CLAUDE: "Claude",
  CODEX: "Codex",
  GEMINI: "Gemini",
  COPILOT: "Copilot",
  CUSTOM: "Custom",
}

function formatDownloads(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}w`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
}

interface Finding {
  name: string
  passed: boolean
}

interface Dependency {
  runtime?: string
  apiKeys?: string[]
  [key: string]: unknown
}

export default async function SkillDetailPage({ params }: Props) {
  const { id } = await params

  const skill = await prisma.skill.findUnique({
    where: { id },
    include: {
      author: { select: { name: true, email: true } },
      versions: {
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      securityReports: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  })

  if (!skill || !skill.isPublished) notFound()

  const authorName = skill.author.name || skill.author.email || "unknown"
  const latestVersion = skill.versions[0]
  const versionLabel = latestVersion?.version ?? "1.0.0"
  const securityReport = skill.securityReports[0] ?? null
  const deps = (skill.dependencies as Dependency) ?? {}

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* ── 终端窗口风格头部 ── */}
      <TerminalWindow title={skill.name}>
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-primary font-bold text-lg">{skill.name}</span>
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
            <span>v{versionLabel}</span>
            <span>·</span>
            <span>@{authorName}</span>
            <span>·</span>
            <span>更新于 {formatDate(skill.updatedAt)}</span>
          </div>
          <div className="flex items-center gap-4 text-sm font-mono text-muted-foreground">
            <span>⬇ {formatDownloads(skill.downloads)}</span>
            <span>⭐ {skill.ratingAvg.toFixed(1)} ({skill.ratingCount})</span>
            {securityReport && (
              <span className={securityReport.passed ? "text-primary" : "text-destructive"}>
                🛡️ {securityReport.passed ? "安全扫描通过" : "安全扫描未通过"}
              </span>
            )}
          </div>
        </div>
      </TerminalWindow>

      {/* ── 安装命令 ── */}
      {skill.supportedAgents.length > 0 && (
        <section className="mt-8">
          <h2 className="font-mono text-sm text-muted-foreground mb-4">
            {"// ─── 安装 ─────────────────────────────────────"}
          </h2>
          <InstallTabs skillName={skill.name} agents={skill.supportedAgents} />
        </section>
      )}

      {/* ── 描述 ── */}
      <section className="mt-8">
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── 描述 ─────────────────────────────────────"}
        </h2>
        <div className="prose prose-invert prose-sm max-w-none font-mono text-sm text-foreground/80 whitespace-pre-wrap">
          {skill.content}
        </div>
      </section>

      {/* ── 支持的 Agent ── */}
      <section className="mt-8">
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── 支持的 Agent ─────────────────────────────"}
        </h2>
        <div className="flex flex-wrap gap-2">
          {skill.supportedAgents.map((agent) => (
            <span
              key={agent}
              className="px-3 py-1 rounded border border-border bg-muted/30 font-mono text-xs text-foreground/80"
            >
              {agentLabels[agent] ?? agent}
            </span>
          ))}
        </div>
      </section>

      {/* ── 依赖说明 ── */}
      {(deps.runtime || (deps.apiKeys && (deps.apiKeys as string[]).length > 0)) && (
        <section className="mt-8">
          <h2 className="font-mono text-sm text-muted-foreground mb-4">
            {"// ─── 依赖说明 ─────────────────────────────────"}
          </h2>
          <div className="rounded border border-border bg-card p-4 space-y-2 font-mono text-sm">
            {deps.runtime && (
              <div>
                <span className="text-muted-foreground">运行环境: </span>
                <span className="text-foreground/80">{deps.runtime}</span>
              </div>
            )}
            {deps.apiKeys && (deps.apiKeys as string[]).length > 0 && (
              <div>
                <span className="text-muted-foreground">API Keys: </span>
                <span className="text-foreground/80">
                  {(deps.apiKeys as string[]).join(", ")}
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── 安全报告 ── */}
      {securityReport && (
        <section className="mt-8">
          <h2 className="font-mono text-sm text-muted-foreground mb-4">
            {"// ─── 安全报告 ─────────────────────────────────"}
          </h2>
          <div className="rounded border border-border bg-card p-4 space-y-3 font-mono text-sm">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">🛡️ 风险等级:</span>
              <span className={riskLevelMap[securityReport.riskLevel].className}>
                {riskLevelMap[securityReport.riskLevel].label}
              </span>
            </div>
            {Array.isArray(securityReport.findings) && (
              <div className="space-y-1">
                {(securityReport.findings as unknown as Finding[]).map((f, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className={f.passed ? "text-primary" : "text-destructive"}>
                      {f.passed ? "✓" : "✗"}
                    </span>
                    <span className="text-foreground/80">{f.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── 版本历史 ── */}
      {skill.versions.length > 0 && (
        <section className="mt-8">
          <h2 className="font-mono text-sm text-muted-foreground mb-4">
            {"// ─── 版本历史 ─────────────────────────────────"}
          </h2>
          <div className="rounded border border-border bg-card overflow-hidden">
            {skill.versions.map((v) => (
              <div
                key={v.id}
                className="flex items-start gap-3 px-4 py-3 border-b border-border last:border-b-0 font-mono text-sm"
              >
                <span className="shrink-0 text-primary">v{v.version}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  ({formatDate(v.createdAt)})
                </span>
                {v.changelog && (
                  <span className="text-foreground/70 text-xs">{v.changelog}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
