import { auth } from "@/lib/auth"
import { getProStatus } from "@/lib/actions/pro"
import Link from "next/link"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Pro 会员 - SkillsHub",
  description: "解锁 AI 自动评测报告等高级功能",
}

const features = [
  { name: "AI 自动评测报告", free: false, pro: true },
  { name: "语义搜索", free: true, pro: true },
  { name: "Skill 发布", free: true, pro: true },
  { name: "收藏与订阅", free: true, pro: true },
  { name: "优先技术支持", free: false, pro: true },
  { name: "高级数据分析", free: false, pro: true },
]

export default async function ProPage() {
  const session = await auth()
  const proStatus = session ? await getProStatus() : { isPro: false }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── Pro 会员 ──────────────────────────────────"}
      </h1>

      {proStatus.isPro && (
        <div className="rounded border border-primary/50 bg-primary/10 p-4 mb-6">
          <p className="font-mono text-sm text-primary">
            ✓ 您已是 Pro 会员，到期时间：{proStatus.expiresAt?.toLocaleDateString()}
          </p>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Free */}
        <div className="rounded border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/50">
            <span className="font-mono text-sm">Free</span>
            <p className="font-mono text-2xl mt-1">¥0<span className="text-xs text-muted-foreground">/月</span></p>
          </div>
          <div className="p-4 space-y-3">
            {features.map((f) => (
              <div key={f.name} className="flex items-center gap-2 text-sm">
                <span className={f.free ? "text-primary" : "text-muted-foreground"}>
                  {f.free ? "✓" : "✗"}
                </span>
                <span className={f.free ? "text-foreground" : "text-muted-foreground"}>
                  {f.name}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Pro */}
        <div className="rounded border border-primary/50 bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-primary/30 bg-primary/5">
            <span className="font-mono text-sm text-primary">Pro</span>
            <p className="font-mono text-2xl mt-1">¥29<span className="text-xs text-muted-foreground">/月</span></p>
          </div>
          <div className="p-4 space-y-3">
            {features.map((f) => (
              <div key={f.name} className="flex items-center gap-2 text-sm">
                <span className="text-primary">✓</span>
                <span className="text-foreground">{f.name}</span>
              </div>
            ))}
            {!proStatus.isPro && (
              <button className="w-full mt-4 rounded bg-primary text-primary-foreground py-2 font-mono text-sm hover:bg-primary/90 transition-colors">
                升级 Pro
              </button>
            )}
          </div>
        </div>
      </div>

      {!session && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link href="/auth/login" className="text-primary hover:underline">登录</Link> 后升级 Pro 会员
        </p>
      )}
    </div>
  )
}
