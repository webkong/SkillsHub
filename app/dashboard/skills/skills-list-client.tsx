"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { deleteUnpublishedSkill, toggleSkillPublish, updateSkillVisibility } from "@/lib/actions/publish"
import { cn } from "@/lib/utils"

interface SkillItem {
  id: string
  name: string
  slug: string
  namespace: string
  visibility: "PRIVATE" | "PUBLIC"
  description: string
  isPublished: boolean
  downloads: number
  ratingAvg: number
  latestVersion: string
}

interface Props {
  skills: SkillItem[]
  currentStatus?: string
}

const tabs = [
  { label: "全部", value: undefined },
  { label: "已发布", value: "published" },
  { label: "草稿", value: "draft" },
  { label: "公开", value: "public" },
  { label: "私有", value: "private" },
] as const

export function SkillsListClient({ skills, currentStatus }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function handleTabClick(value: string | undefined) {
    const params = new URLSearchParams()
    if (value) params.set("status", value)
    router.push(`/dashboard/skills${params.toString() ? `?${params}` : ""}`)
  }

  async function handleToggle(skillId: string) {
    startTransition(async () => {
      const result = await toggleSkillPublish(skillId)
      if (result.error) {
        alert(result.error)
      }
      router.refresh()
    })
  }

  async function handleVisibility(skillId: string, visibility: "PRIVATE" | "PUBLIC") {
    startTransition(async () => {
      const result = await updateSkillVisibility(skillId, visibility)
      if (result.error) alert(result.error)
      router.refresh()
    })
  }

  async function handleDelete(skill: SkillItem) {
    if (skill.isPublished) return
    const confirmed = window.confirm(`确认删除未发布的 Skill：${skill.name}？此操作不可恢复。`)
    if (!confirmed) return

    startTransition(async () => {
      const result = await deleteUnpublishedSkill(skill.id)
      if (result.error) alert(result.error)
      router.refresh()
    })
  }

  return (
    <>
      {/* 操作栏：Tab 筛选 + 新建按钮 */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex gap-1 rounded border border-border bg-card p-1">
          {tabs.map((tab) => (
            <button
              key={tab.label}
              onClick={() => handleTabClick(tab.value)}
              className={cn(
                "rounded px-3 py-1 font-mono text-xs transition-colors",
                currentStatus === tab.value || (!currentStatus && !tab.value)
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <Link
          href="/dashboard/skills/new"
          className="rounded border border-primary bg-primary/10 px-4 py-1.5 font-mono text-sm text-primary hover:bg-primary/20 transition-colors"
        >
          + 发布新 Skill
        </Link>
      </div>

      {/* Skill 列表 */}
      {skills.length === 0 ? (
        <div className="rounded border border-border bg-card p-6 text-center">
          <p className="font-mono text-sm text-muted-foreground">暂无 Skill</p>
          <Link
            href="/dashboard/skills/new"
            className="font-mono text-xs text-primary hover:underline mt-2 inline-block"
          >
            发布第一个 Skill →
          </Link>
        </div>
      ) : (
        <div className="rounded border border-border bg-card overflow-hidden">
          {skills.map((skill) => (
            <div
              key={skill.id}
              className="flex items-center justify-between px-4 py-3 border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/dashboard/skills/${skill.id}`}
                    className="font-mono text-sm text-primary hover:underline"
                  >
                    {skill.name}
                  </Link>
                  <span className="font-mono text-xs text-muted-foreground">
                    v{skill.latestVersion}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-xs px-1.5 py-0.5 rounded",
                      skill.isPublished
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {skill.isPublished ? "已发布" : "草稿"}
                  </span>
                  <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                    {skill.visibility === "PUBLIC" ? "公开" : "私有"}
                  </span>
                </div>
                <p className="font-mono text-xs text-muted-foreground truncate mt-0.5">
                  @{skill.namespace}/{skill.slug} · {skill.description}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 ml-4">
                <span className="font-mono text-xs text-muted-foreground">
                  ⬇ {skill.downloads}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  ⭐ {skill.ratingAvg.toFixed(1)}
                </span>
                <button
                  onClick={() => handleVisibility(skill.id, skill.visibility === "PUBLIC" ? "PRIVATE" : "PUBLIC")}
                  disabled={isPending}
                  className="rounded border border-border px-2 py-0.5 font-mono text-xs text-muted-foreground hover:text-primary hover:border-primary transition-colors disabled:opacity-50"
                >
                  {skill.visibility === "PUBLIC" ? "设为私有" : "设为公开"}
                </button>
                <button
                  onClick={() => handleToggle(skill.id)}
                  disabled={isPending}
                  className={cn(
                    "rounded border px-2 py-0.5 font-mono text-xs transition-colors disabled:opacity-50",
                    skill.isPublished
                      ? "border-destructive/50 text-destructive hover:bg-destructive/10"
                      : "border-primary/50 text-primary hover:bg-primary/10"
                  )}
                >
                  {skill.isPublished ? "停止发布" : "重新发布"}
                </button>
                <Link
                  href={`/dashboard/skills/${skill.id}`}
                  className="rounded border border-border px-2 py-0.5 font-mono text-xs text-muted-foreground hover:text-primary hover:border-primary transition-colors"
                >
                  编辑
                </Link>
                {!skill.isPublished && (
                  <button
                    onClick={() => handleDelete(skill)}
                    disabled={isPending}
                    className="rounded border border-destructive/50 px-2 py-0.5 font-mono text-xs text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                  >
                    删除
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
