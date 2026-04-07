"use client"

import { useState, useTransition, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { publishSkill } from "@/lib/actions/publish"
import { TerminalWindow } from "@/components/terminal/terminal-window"

const TEMPLATE = `---
name: my-skill
version: 1.0.0
description: 一句话描述你的 Skill
author: your-name
category: coding
supportedAgents: [CLAUDE, CODEX]
---

# 使用说明

描述你的 Skill 功能和使用方法...

## 示例

\`\`\`
示例用法
\`\`\`
`

export default function NewSkillPage() {
  const router = useRouter()
  const [content, setContent] = useState(TEMPLATE)
  const [isPending, startTransition] = useTransition()
  const [errors, setErrors] = useState<
    { line: number; field: string; message: string; suggestion?: string }[]
  >([])
  const [submitError, setSubmitError] = useState("")
  const [success, setSuccess] = useState(false)

  const handleSubmit = useCallback(() => {
    setErrors([])
    setSubmitError("")

    startTransition(async () => {
      const result = await publishSkill(content)

      if (result.validationErrors) {
        setErrors(result.validationErrors)
        return
      }

      if (result.error) {
        setSubmitError(result.error)
        return
      }

      if (result.success) {
        setSuccess(true)
        setTimeout(() => router.push("/dashboard/skills"), 1500)
      }
    })
  }, [content, router])

  return (
    <div>
      <TerminalWindow title="skills/new">
        <p className="text-primary">$ skillshub publish --new</p>
        <p className="text-muted-foreground">粘贴或编辑你的 SKILL.md 内容，然后点击发布。</p>
      </TerminalWindow>

      {/* 入口选择 */}
      <div className="mt-4 flex items-center gap-4 font-mono text-sm">
        <span className="text-primary border-b border-primary pb-0.5">简单粘贴模式</span>
        <Link
          href="/dashboard/skills/new/editor"
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          Monaco 编辑器模式 →
        </Link>
      </div>

      <div className="mt-6 space-y-4">
        <h2 className="font-mono text-sm text-muted-foreground">
          {"// ─── SKILL.md 内容 ─────────────────────────────"}
        </h2>

        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            setErrors([])
            setSubmitError("")
          }}
          rows={20}
          className="w-full rounded border border-border bg-card p-4 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary resize-y"
          placeholder="在此粘贴 SKILL.md 内容..."
          disabled={isPending}
        />

        {/* 验证错误 */}
        {errors.length > 0 && (
          <div className="rounded border border-destructive/50 bg-destructive/5 p-4 space-y-2">
            <p className="font-mono text-sm text-destructive">验证失败：</p>
            {errors.map((err, i) => (
              <div key={i} className="font-mono text-xs">
                <span className="text-destructive">
                  第 {err.line} 行 [{err.field}]: {err.message}
                </span>
                {err.suggestion && (
                  <p className="text-muted-foreground mt-0.5 ml-4">
                    💡 {err.suggestion}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 提交错误 */}
        {submitError && (
          <div className="rounded border border-destructive/50 bg-destructive/5 p-3">
            <p className="font-mono text-sm text-destructive">{submitError}</p>
          </div>
        )}

        {/* 成功提示 */}
        {success && (
          <div className="rounded border border-primary/50 bg-primary/5 p-3">
            <p className="font-mono text-sm text-primary">
              ✓ 发布成功！正在跳转...
            </p>
          </div>
        )}

        <div className="flex justify-end">
          <button
            onClick={handleSubmit}
            disabled={isPending || success}
            className="rounded border border-primary bg-primary/10 px-6 py-2 font-mono text-sm text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
          >
            {isPending ? "发布中..." : "发布 Skill"}
          </button>
        </div>
      </div>
    </div>
  )
}
