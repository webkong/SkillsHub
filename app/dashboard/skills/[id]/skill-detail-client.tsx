"use client"

import { useState, useTransition, useCallback } from "react"
import { useRouter } from "next/navigation"
import { submitNewVersion, rollbackVersion } from "@/lib/actions/version"
import { toggleSkillPublish } from "@/lib/actions/publish"
import { ZipUpload } from "@/components/dashboard/zip-upload"

interface VersionInfo {
  id: string
  version: string
  changelog: string | null
  packageUrl: string | null
  isActive: boolean
  createdAt: string
}

interface SkillDetailClientProps {
  skillId: string
  skillName: string
  currentContent: string
  versions: VersionInfo[]
  isPublished: boolean
}

function packageDownloadHref(packageUrl: string): string {
  if (/^https?:\/\//i.test(packageUrl)) return packageUrl
  return `/api/packages/download?url=${encodeURIComponent(packageUrl)}`
}

export function SkillDetailClient({
  skillId,
  skillName,
  currentContent,
  versions,
  isPublished,
}: SkillDetailClientProps) {
  const router = useRouter()
  const [content, setContent] = useState(currentContent)
  const [changelog, setChangelog] = useState("")
  const [isPending, startTransition] = useTransition()
  const [errors, setErrors] = useState<
    { line: number; field: string; message: string; suggestion?: string }[]
  >([])
  const [message, setMessage] = useState("")
  const [messageType, setMessageType] = useState<"success" | "error">("success")
  const [showUnpublishConfirm, setShowUnpublishConfirm] = useState(false)

  const showMsg = (text: string, type: "success" | "error") => {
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
        showMsg(result.error, "error")
        return
      }
      if (result.success) {
        showMsg("新版本提交成功！", "success")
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
          showMsg(result.error, "error")
          return
        }
        if (result.success) {
          showMsg(`已回滚到版本 ${versionLabel}`, "success")
          router.refresh()
        }
      })
    },
    [skillId, router]
  )

  const handleTogglePublish = useCallback(() => {
    if (isPublished) {
      setShowUnpublishConfirm(true)
      return
    }
    startTransition(async () => {
      const result = await toggleSkillPublish(skillId)
      if (result.error) {
        showMsg(result.error, "error")
        return
      }
      showMsg("已重新发布", "success")
      router.refresh()
    })
  }, [skillId, isPublished, router])

  const confirmUnpublish = useCallback(() => {
    setShowUnpublishConfirm(false)
    startTransition(async () => {
      const result = await toggleSkillPublish(skillId)
      if (result.error) {
        showMsg(result.error, "error")
        return
      }
      showMsg("已停止发布", "success")
      router.refresh()
    })
  }, [skillId, router])

  return (
    <div className="space-y-6">
      {/* 发布状态控制 */}
      <section className="flex items-center justify-between rounded border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground">发布状态：</span>
          <span
            className={`font-mono text-sm px-2 py-0.5 rounded ${
              isPublished
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {isPublished ? "已发布" : "未发布"}
          </span>
        </div>
        <button
          onClick={handleTogglePublish}
          disabled={isPending}
          className={`rounded border px-4 py-1.5 font-mono text-sm transition-colors disabled:opacity-50 ${
            isPublished
              ? "border-destructive/50 text-destructive hover:bg-destructive/10"
              : "border-primary/50 text-primary hover:bg-primary/10"
          }`}
        >
          {isPublished ? "停止发布" : "重新发布"}
        </button>
      </section>

      {/* 停止发布确认对话框 */}
      {showUnpublishConfirm && (
        <div className="rounded border border-destructive/50 bg-destructive/5 p-4 space-y-3">
          <p className="font-mono text-sm text-destructive">⚠ 确认停止发布</p>
          <p className="font-mono text-xs text-muted-foreground">
            停止后 Skill 将从市场下架，已安装用户不受影响。
          </p>
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => setShowUnpublishConfirm(false)}
              className="rounded border border-border px-3 py-1 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              取消
            </button>
            <button
              onClick={confirmUnpublish}
              disabled={isPending}
              className="rounded border border-destructive bg-destructive/10 px-3 py-1 font-mono text-xs text-destructive hover:bg-destructive/20 transition-colors disabled:opacity-50"
            >
              {isPending ? "处理中..." : "确认停止发布"}
            </button>
          </div>
        </div>
      )}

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

        {versions.length > 0 && (
          <ZipUpload
            skillId={skillId}
            versionId={versions[0].id}
            currentPackageUrl={versions[0].packageUrl}
            onUploadComplete={() => router.refresh()}
          />
        )}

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
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="font-mono text-xs text-muted-foreground/60">
                      {new Date(v.createdAt).toLocaleString("zh-CN")}
                    </span>
                    {v.packageUrl && (
                      <a
                        href={packageDownloadHref(v.packageUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        📦 下载 zip 包
                      </a>
                    )}
                  </div>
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
