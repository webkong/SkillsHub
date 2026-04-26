"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

const MAX_SIZE = 50 * 1024 * 1024

function validateFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith(".zip")) return "仅支持 .zip 格式"
  if (file.size <= 0) return "文件不能为空"
  if (file.size > MAX_SIZE) return "文件大小不能超过 50MB"
  return null
}

export default function NewSkillPage() {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [selectedFile, setSelectedFile] = useState<{ name: string; size: number } | null>(null)
  const [visibility, setVisibility] = useState<"PRIVATE" | "PUBLIC">("PRIVATE")
  const [namespaceType, setNamespaceType] = useState<"user" | "group">("user")
  const [groupId, setGroupId] = useState("")
  const [namespaceInfo, setNamespaceInfo] = useState<{ username: string | null; groups: { id: string; name: string; slug: string }[] }>({ username: null, groups: [] })

  useEffect(() => {
    fetch("/api/skill-groups")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setNamespaceInfo({ username: data.username ?? null, groups: data.groups ?? [] })
      })
      .catch(() => {})
  }, [])

  const upload = useCallback((file: File) => {
    setSelectedFile({ name: file.name, size: file.size })
    const validationError = validateFile(file)
    if (validationError) {
      setError(validationError)
      return
    }

    setError(null)
    setSuccess(false)
    setUploading(true)
    setProgress(0)

    const formData = new FormData()
    formData.append("file", file)
    formData.append("visibility", visibility)
    formData.append("namespaceType", namespaceType)
    if (namespaceType === "group") formData.append("groupId", groupId)

    const xhr = new XMLHttpRequest()
    xhr.open("POST", "/api/skills/upload")

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setProgress(Math.round((event.loaded / event.total) * 100))
      }
    }

    xhr.onload = () => {
      setUploading(false)
      try {
        const data = JSON.parse(xhr.responseText) as {
          success?: boolean
          skillId?: string
          error?: string
          validationErrors?: { field: string; message: string }[]
        }
        if (xhr.status === 200 && data.success) {
          setSuccess(true)
          setTimeout(() => router.push(data.skillId ? `/dashboard/skills/${data.skillId}` : "/dashboard/skills"), 900)
          return
        }

        const details = data.validationErrors
          ?.slice(0, 3)
          .map((err) => `[${err.field}] ${err.message}`)
          .join("；")
        setError(details ? `${data.error || "发布失败"}：${details}` : data.error || "发布失败")
      } catch {
        setError("发布失败")
      }
    }

    xhr.onerror = () => {
      setUploading(false)
      setError("网络错误，请重试")
    }

    xhr.send(formData)
  }, [router, visibility, namespaceType, groupId])

  const handleDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer.files[0]
    if (file) upload(file)
  }, [upload])

  const handleFileSelect = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) upload(file)
    event.target.value = ""
  }, [upload])

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem-3rem)]">
      <div className="flex items-center justify-between border-b border-border px-4 py-2 bg-card">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/skills"
            className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            ← 返回 Skill 管理
          </Link>
          <h1 className="font-mono text-sm text-muted-foreground">
            {"// ─── Skill zip 包发布 ─────────────────"}
          </h1>
        </div>
        <div className="flex gap-1 rounded border border-border bg-background p-1 font-mono text-xs">
          <span className="rounded bg-primary/10 px-3 py-1 text-primary">
            zip 包模式
          </span>
          <Link
            href="/dashboard/skills/new/editor"
            className="rounded px-3 py-1 text-muted-foreground hover:text-foreground transition-colors"
          >
            Monaco 编辑器模式
          </Link>
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col w-1/2 border-r border-border">
          <div className="px-3 py-1.5 border-b border-border bg-muted/30">
            <span className="font-mono text-xs text-muted-foreground">上传 zip 包</span>
          </div>
          <div className="flex-1 min-h-0 bg-card p-4">
            <div
              onDragOver={(event) => { event.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              className={`flex h-full cursor-pointer flex-col items-center justify-center rounded border-2 border-dashed px-6 text-center transition-colors ${
                dragOver
                  ? "border-primary bg-primary/5"
                  : "border-border bg-background hover:border-muted-foreground"
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".zip"
                onChange={handleFileSelect}
                className="hidden"
              />

              {uploading ? (
                <div className="space-y-3">
                  <p className="font-mono text-sm text-muted-foreground">发布中... {progress}%</p>
                  <div className="mx-auto h-1.5 w-64 max-w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-mono text-sm text-foreground">拖拽 .zip 文件到此处，或点击选择文件</p>
                  <p className="font-mono text-xs text-muted-foreground">zip 内需包含符合规范的 SKILL.md，文件大小 ≤50MB</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col w-1/2">
          <div className="px-3 py-1.5 border-b border-border bg-muted/30">
            <span className="font-mono text-xs text-muted-foreground">发布检查</span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto bg-card p-4 font-mono text-sm">
            <div className="space-y-4">
              <div className="rounded border border-border bg-muted/30 p-3">
                <p className="text-primary">$ sklhub publish --zip</p>
                <p className="mt-1 text-xs text-muted-foreground">上传后会自动检查 zip 结构、SKILL.md 格式、路径安全，并把包存入配置的 GitHub/S3 存储。</p>
              </div>

              <div className="space-y-2 text-xs text-muted-foreground">
                <p className="text-foreground">校验规则</p>
                <p>✓ zip 根目录包含 SKILL.md，或只包含一个顶层 skill 目录</p>
                <p>✓ SKILL.md frontmatter 符合 Skill 标准</p>
                <p>✓ 不包含路径穿越、加密文件或不支持的压缩方法</p>
                <p>✓ 文件大小 ≤50MB，解压后体积 ≤100MB</p>
              </div>

              <div className="space-y-3 rounded border border-border bg-background p-3 text-xs">
                <p className="text-foreground">发布设置</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility("PRIVATE")}
                    className={`rounded border px-3 py-2 text-left font-mono ${visibility === "PRIVATE" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    私有
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility("PUBLIC")}
                    className={`rounded border px-3 py-2 text-left font-mono ${visibility === "PUBLIC" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    公开
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNamespaceType("user")}
                    className={`rounded border px-3 py-2 text-left font-mono ${namespaceType === "user" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    @{namespaceInfo.username || "未设置"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNamespaceType("group")}
                    className={`rounded border px-3 py-2 text-left font-mono ${namespaceType === "group" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    分组
                  </button>
                </div>
                {namespaceType === "group" && (
                  <select
                    value={groupId}
                    onChange={(e) => setGroupId(e.target.value)}
                    className="w-full rounded border border-border bg-card px-3 py-2 font-mono"
                  >
                    <option value="">选择分组</option>
                    {namespaceInfo.groups.map((group) => (
                      <option key={group.id} value={group.id}>@{group.slug} · {group.name}</option>
                    ))}
                  </select>
                )}
                {!namespaceInfo.username && (
                  <p className="text-destructive">发布前请先在用户设置中设置 Skill 路径用户名。</p>
                )}
              </div>

              {selectedFile && (
                <div className="rounded border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">当前文件</p>
                  <p className="mt-1 truncate text-foreground">{selectedFile.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-border px-4 py-2.5 bg-card">
        {error && (
          <span className="font-mono text-xs text-destructive">{error}</span>
        )}

        {success && (
          <span className="font-mono text-xs text-primary">✓ 发布成功！正在跳转...</span>
        )}
        {!error && !success && (
          <span className="font-mono text-xs text-muted-foreground">等待上传 zip 包</span>
        )}

        <div className="flex-1" />
        <span className="font-mono text-xs text-muted-foreground">
          {uploading ? `${progress}%` : selectedFile ? selectedFile.name : "zip mode"}
        </span>
      </div>
    </div>
  )
}
