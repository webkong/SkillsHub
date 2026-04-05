import { RankingsClient } from "./rankings-client"

export const metadata = {
  title: "排行榜 - SkillsHub",
  description: "查看精选推荐、热门下载、最新发布的 AI Agent Skills 排行榜",
}

export default function RankingsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 排行榜 ─────────────────────────────────"}
      </h1>
      <RankingsClient />
    </div>
  )
}
