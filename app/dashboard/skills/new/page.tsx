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
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [visibility, setVisibility] = useState<"PRIVATE" | "PUBLIC">("PRIVATE")
  const [namespaceType, setNamespaceType] = useState<"user" | "group">("user")
  const [groupId, setGroupId] = useState("")
  const [namespaceInfo, setNamespaceInfo] = useState<{ username: string | null; groups: { id: string; name: string; slug: string }[] }>({ username: null, groups: [] })
  const [version, setVersion] = useState("1.0.0")
  const [category, setCategory] = useState("tools")
  const [customCategory, setCustomCategory] = useState("")
  const [categories, setCategories] = useState<{ id: string; name: string; slug: string }[]>([])
  const owner = namespaceType === "group"
    ? namespaceInfo.groups.find((group) => group.id === groupId)?.slug || "选择分组"
    : namespaceInfo.username || "未设置"
  const effectiveCategory = category === "__custom__" ? customCategory.trim() : category
  const categoryOptions = [
    { id: "tools", slug: "tools", name: "Tools" },
    ...categories.filter((cat) => cat.slug !== "tools"),
  ]

  useEffect(() => {
    fetch("/api/skill-groups")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setNamespaceInfo({ username: data.username ?? null, groups: data.groups ?? [] })
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetch("/api/home")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.categories) {
          setCategories(data.categories.map((cat: { id: string; name: string; slug: string }) => ({
            id: cat.id,
            name: cat.name,
            slug: cat.slug,
          })))
        }
      })
      .catch(() => {})
  }, [])

  const selectFile = useCallback((file: File) => {
    const validationError = validateFile(file)
    setSelectedFile(file)
    setSuccess(false)
    setProgress(0)
    if (validationError) {
      setError(validationError)
      return
    }

    setError(null)
  }, [])

  const upload = useCallback(() => {
    if (!selectedFile) {
      setError("请先选择 zip 文件")
      return
    }
    const validationError = validateFile(selectedFile)
    if (validationError) {
      setError(validationError)
      return
    }
    if (!namespaceInfo.username) {
      setError("发布前请先设置 Skill 路径用户名")
      return
    }
    if (namespaceType === "group" && !groupId) {
      setError("请选择发布分组")
      return
    }

    setError(null)
    setSuccess(false)
    setUploading(true)
    setProgress(0)

    const formData = new FormData()
    formData.append("file", selectedFile)
    formData.append("visibility", visibility)
    formData.append("namespaceType", namespaceType)
    formData.append("version", version)
    formData.append("category", effectiveCategory || "tools")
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
  }, [router, selectedFile, visibility, namespaceType, groupId, version, effectiveCategory, namespaceInfo.username])

  const handleDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer.files[0]
    if (file) selectFile(file)
  }, [selectFile])

  const handleFileSelect = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) selectFile(file)
    event.target.value = ""
  }, [selectFile])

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
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col w-1/2 border-r border-border">
          <div className="px-3 py-1.5 border-b border-border bg-muted/30">
            <span className="font-mono text-xs text-muted-foreground">上传 zip 包</span>
          </div>
          <div className="flex-1 min-h-0 bg-card p-4 space-y-4 overflow-auto">
            <div className="rounded border border-border bg-background p-4">
              <div className="grid gap-3">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Visibility</label>
                    <div className="grid grid-cols-2 gap-2 rounded border border-border bg-muted/30 p-1 font-mono text-sm">
                      <button
                        type="button"
                        onClick={() => setVisibility("PRIVATE")}
                        className={`rounded px-3 py-2 transition-colors ${visibility === "PRIVATE" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        私有
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibility("PUBLIC")}
                        className={`rounded px-3 py-2 transition-colors ${visibility === "PUBLIC" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        公开
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Namespace</label>
                    <div className="grid grid-cols-2 gap-2 rounded border border-border bg-muted/30 p-1 font-mono text-sm">
                      <button
                        type="button"
                        onClick={() => setNamespaceType("user")}
                        className={`rounded px-3 py-2 transition-colors ${namespaceType === "user" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        @{namespaceInfo.username || "未设置"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNamespaceType("group")}
                        className={`rounded px-3 py-2 transition-colors ${namespaceType === "group" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        分组
                      </button>
                    </div>
                  </div>
                </div>
                {namespaceType === "group" && (
                  <div>
                    <label className="mb-1 block font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Group</label>
                    <select
                      value={groupId}
                      onChange={(e) => setGroupId(e.target.value)}
                      className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="">选择分组</option>
                      {namespaceInfo.groups.map((group) => (
                        <option key={group.id} value={group.id}>@{group.slug} · {group.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="mb-1 block font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Owner</label>
                  <div className="rounded border border-border bg-muted/40 px-3 py-2 font-mono text-sm text-foreground">
                    @{owner}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Version</label>
                  <input
                    type="text"
                    value={version}
                    onChange={(event) => setVersion(event.target.value)}
                    placeholder="1.0.0"
                    className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Category</label>
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat.id} value={cat.slug}>{cat.slug} · {cat.name}</option>
                    ))}
                    <option value="__custom__">自定义分类</option>
                  </select>
                </div>
                {category === "__custom__" && (
                  <div>
                    <label className="mb-1 block font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Custom Category</label>
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(event) => setCustomCategory(event.target.value)}
                      placeholder="my-category"
                      className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                )}
              </div>
            </div>
            <div
              onDragOver={(event) => { event.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              className={`flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded border-2 border-dashed px-6 text-center transition-colors ${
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
                  <p className="font-mono text-sm text-foreground">
                    {selectedFile ? selectedFile.name : "拖拽 .zip 文件到此处，或点击选择文件"}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">zip 内需包含符合规范的 SKILL.md，文件大小 ≤50MB</p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={upload}
              disabled={uploading || !selectedFile}
              className="w-full rounded border border-primary bg-primary/10 px-4 py-2.5 font-mono text-sm text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:border-border disabled:bg-muted/30 disabled:text-muted-foreground"
            >
              {uploading ? `发布中... ${progress}%` : "提交发布"}
            </button>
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

        {!namespaceInfo.username && !error && (
          <span className="font-mono text-xs text-destructive">发布前请先设置 Skill 路径用户名</span>
        )}

        {success && (
          <span className="font-mono text-xs text-primary">✓ 发布成功！正在跳转...</span>
        )}
        {!error && !success && namespaceInfo.username && (
          <span className="font-mono text-xs text-muted-foreground">
            {selectedFile ? "已选择 zip 包，点击提交发布" : "等待选择 zip 包"}
          </span>
        )}

        <div className="flex-1" />
        <span className="font-mono text-xs text-muted-foreground">
          {uploading ? `${progress}%` : selectedFile ? selectedFile.name : "zip mode"}
        </span>
      </div>
    </div>
  )
}
