"use client"

import { useState, useTransition, useCallback } from "react"
import { useRouter } from "next/navigation"
import { submitNewVersion, rollbackVersion } from "@/lib/actions/version"

interface VersionInfo {
  id: string
  version: string
  changelog: string | null
  isActive: boolean
  createdAt: string
}

interface EditSkillClientProps {
  skillId: string
  skillName: string
  currentContent: string
  versions: VersionInfo[]
}

export function EditSkillClient({
  skillId,
  skillName,
  currentContent,
  versions,
}: EditSkillClientProps) {
  const router = useRouter()
  const [content, setContent] = useState(currentContent)
  const [changelog, setChangelog] = useState("")
  const [isPending, startTransition] = useTransition()
  const [errors, setErrors] = useState<
    { line: number; field: string; message: string; suggestion?: string }[]
  >([])
  const [message, setMessage] = useState("")
  const [messageType, setMessageType] = useState<"success" | "error">("success")

  const showMessage = (text: string, type: "success" | "error") => {
    setMessage(text)
    setMessageType(type)
  }

  const handleSubmitVersion = useCallback(() => {
    setErrors([])
    setMessage("")

    startTransition(async () => {
      const result = await submitNewVersion(skillId, content, changelog || undefined)

      if (result.validationErrors) {
        setErrors(result.validationErrors)
        return
      }
      if (result.error) {
        showMessage(result.error, "error")
        return
      }
      if (result.success) {
        showMessage("新版本提交成功！", "success")
        setChangelog("")
        router.refresh()
      }
    })
  }, [skillId, content, changelog, router])

  const handleRollback = useCallback(
    (versionId: string, versionLabel: string) => {
      if (!confirm(`确定要回滚到版本 ${versionLabel} 吗？`)) return

      setMessage("")
      startTransition(async () => {
        const result = await rollbackVersion(skillId, versionId)
        if (result.error) {
          showMessage(result.error, "error")
          return
        }
        if (result.success) {
          showMessage(`已回滚到版本 ${versionLabel}`, "success")
          router.refresh()
        }
      })
    },
    [skillId, router]
  )

  return (
    <div className="mt-6 space-y-6">
      {/* 提交新版本 */}
      <section>
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── 提交新版本 ─────────────────────────────────"}
        </h2>

        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            setErrors([])
            setMessage("")
          }}
          rows={16}
          className="w-full rounded border border-border bg-card p-4 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary resize-y"
          placeholder="编辑 SKILL.md 内容..."
          disabled={isPending}
        />

        <input
          type="text"
          value={changelog}
          onChange={(e) => setChangelog(e.target.value)}
          placeholder="更新日志（可选）：描述本次版本变更..."
          className="mt-3 w-full rounded border border-border bg-card px-4 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          disabled={isPending}
        />

        {errors.length > 0 && (
          <div className="mt-3 rounded border border-destructive/50 bg-destructive/5 p-4 space-y-2">
            <p className="font-mono text-sm text-destructive">验证失败：</p>
            {errors.map((err, i) => (
              <div key={i} className="font-mono text-xs">
                <span className="text-destructive">
                  第 {err.line} 行 [{err.field}]: {err.message}
                </span>
                {err.suggestion && (
                  <p className="text-muted-foreground mt-0.5 ml-4">💡 {err.suggestion}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {message && (
          <div
            className={`mt-3 rounded border p-3 ${
              messageType === "success"
                ? "border-primary/50 bg-primary/5"
                : "border-destructive/50 bg-destructive/5"
            }`}
          >
            <p
              className={`font-mono text-sm ${
                messageType === "success" ? "text-primary" : "text-destructive"
              }`}
            >
              {messageType === "success" ? "✓" : "✗"} {message}
            </p>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            onClick={handleSubmitVersion}
            disabled={isPending}
            className="rounded border border-primary bg-primary/10 px-6 py-2 font-mono text-sm text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
          >
            {isPending ? "提交中..." : "提交新版本"}
          </button>
        </div>
      </section>

      {/* 版本历史 */}
      <section>
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── 版本历史 ─────────────────────────────────"}
        </h2>

        {versions.length === 0 ? (
          <div className="rounded border border-border bg-card p-6 text-center">
            <p className="font-mono text-sm text-muted-foreground">暂无版本记录</p>
          </div>
        ) : (
          <div className="rounded border border-border bg-card overflow-hidden">
            {versions.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between px-4 py-3 border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm text-foreground">v{v.version}</span>
                    {v.isActive && (
                      <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                        当前
                      </span>
                    )}
                  </div>
                  {v.changelog && (
                    <p className="font-mono text-xs text-muted-foreground mt-0.5 truncate">
                      {v.changelog}
                    </p>
                  )}
                  <p className="font-mono text-xs text-muted-foreground/60 mt-0.5">
                    {new Date(v.createdAt).toLocaleString("zh-CN")}
                  </p>
                </div>
                <div className="shrink-0 ml-4">
                  {!v.isActive && (
                    <button
                      onClick={() => handleRollback(v.id, v.version)}
                      disabled={isPending}
                      className="rounded border border-border px-3 py-1 font-mono text-xs text-muted-foreground hover:text-foreground hover:border-primary transition-colors disabled:opacity-50"
                    >
                      回滚
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
