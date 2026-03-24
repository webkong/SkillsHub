import Link from "next/link"

export const metadata = {
  title: "企业版 - SkillsHub",
  description: "私有 Skill 库、团队管理、使用统计",
}

const features = [
  { icon: "🔒", title: "私有 Skill 库", desc: "团队专属 Skill 仓库，数据完全隔离" },
  { icon: "👥", title: "团队管理", desc: "邀请成员、角色分配（Admin/Developer/Member）" },
  { icon: "📊", title: "使用统计", desc: "团队 Skill 使用数据分析与报告" },
  { icon: "🛡️", title: "安全合规", desc: "企业级安全扫描与合规审计" },
]

export default function EnterprisePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 企业版 ────────────────────────────────────"}
      </h1>

      <div className="rounded border border-border bg-card p-6 mb-6">
        <h2 className="font-mono text-lg text-foreground mb-2">SkillsHub Enterprise</h2>
        <p className="text-sm text-foreground/80">
          为团队打造的私有 AI Agent Skills 管理平台
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {features.map((f) => (
          <div
            key={f.title}
            className="rounded border border-border bg-card p-4"
          >
            <div className="text-2xl mb-2">{f.icon}</div>
            <h3 className="font-mono text-sm text-foreground mb-1">{f.title}</h3>
            <p className="text-xs text-muted-foreground">{f.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 text-center">
        <p className="text-sm text-muted-foreground mb-4">
          联系我们获取企业版定制方案
        </p>
        <Link
          href="/auth/login"
          className="inline-block rounded bg-primary text-primary-foreground px-6 py-2 font-mono text-sm hover:bg-primary/90 transition-colors"
        >
          联系销售
        </Link>
      </div>
    </div>
  )
}
