"use client"

import { useState, useCallback, useEffect, useMemo, useTransition } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import dynamic from "next/dynamic"
import { validateSkillMd } from "@/lib/validators"
import type { ValidationError } from "@/lib/validators"
import { publishSkill } from "@/lib/actions/publish"

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false })

const TEMPLATES: { label: string; value: string }[] = [
  {
    label: "基础模板",
    value: `---
name: my-skill
version: 1.0.0
description: 一句话描述你的 Skill
author: your-name
category: coding
supportedAgents: [CLAUDE]
---

# 使用说明

描述你的 Skill 功能和使用方法。
`,
  },
  {
    label: "完整模板",
    value: `---
name: my-advanced-skill
version: 1.0.0
description: 一句话描述你的 Skill
author: your-name
category: coding
supportedAgents: [CLAUDE, CODEX, GEMINI]
---

# 使用说明

详细描述你的 Skill 功能。

## 功能特性

- 特性一
- 特性二

## 使用示例

\`\`\`
示例用法
\`\`\`

## 依赖说明

- 运行环境: Node.js >= 18
- API Keys: 无
`,
  },
  {
    label: "最小模板",
    value: `---
name: minimal-skill
version: 1.0.0
description: 最小化 Skill
author: your-name
category: tools
supportedAgents: [CLAUDE]
---

Skill 描述。
`,
  },
]

function parseFrontmatter(content: string) {
  const lines = content.split("\n")
  let startIdx = -1
  let endIdx = -1
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      if (startIdx === -1) startIdx = i
      else { endIdx = i; break }
    }
  }
  const fields: Record<string, string> = {}
  if (startIdx !== -1 && endIdx !== -1) {
    for (let i = startIdx + 1; i < endIdx; i++) {
      const colonIdx = lines[i].indexOf(":")
      if (colonIdx === -1) continue
      const key = lines[i].substring(0, colonIdx).trim()
      const val = lines[i].substring(colonIdx + 1).trim()
      if (key) fields[key] = val
    }
  }
  const body = endIdx !== -1 ? lines.slice(endIdx + 1).join("\n").trim() : content
  return { fields, body }
}

function Preview({ content }: { content: string }) {
  const { fields, body } = useMemo(() => parseFrontmatter(content), [content])
  const hasFields = Object.keys(fields).length > 0

  return (
    <div className="h-full overflow-auto p-4 font-mono text-sm">
      {hasFields && (
        <div className="mb-4 rounded border border-border bg-muted/30 p-3 space-y-1">
          {fields.name && (
            <p className="text-primary text-base font-semibold">
              {fields.name}{" "}
              {fields.version && (
                <span className="text-muted-foreground text-xs">v{fields.version}</span>
              )}
            </p>
          )}
          {fields.description && (
            <p className="text-foreground/80 text-xs">{fields.description}</p>
          )}
          {fields.author && (
            <p className="text-muted-foreground text-xs">@{fields.author}</p>
          )}
          {fields.category && (
            <span className="inline-block mt-1 rounded bg-secondary/20 px-1.5 py-0.5 text-xs text-secondary">
              {fields.category}
            </span>
          )}
          {fields.supportedAgents && (
            <div className="flex gap-1 mt-1 flex-wrap">
              {fields.supportedAgents
                .replace(/^\[/, "").replace(/\]$/, "")
                .split(",")
                .map((a) => a.trim())
                .filter(Boolean)
                .map((agent) => (
                  <span
                    key={agent}
                    className="rounded bg-accent/20 px-1.5 py-0.5 text-xs text-accent"
                  >
                    {agent}
                  </span>
                ))}
            </div>
          )}
        </div>
      )}
      <div className="whitespace-pre-wrap text-foreground/90 leading-relaxed">{body}</div>
    </div>
  )
}

export default function SkillEditorPage() {
  const router = useRouter()
  const [content, setContent] = useState(TEMPLATES[0].value)
  const [errors, setErrors] = useState<ValidationError[]>([])
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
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

  const handleValidate = useCallback(() => {
    const result = validateSkillMd(content)
    setErrors(result.errors)
    if (result.valid) {
      setMessage({ type: "success", text: "✓ 验证通过" })
    } else {
      setMessage({ type: "error", text: `发现 ${result.errors.length} 个问题` })
    }
  }, [content])

  const handlePublish = useCallback(() => {
    const result = validateSkillMd(content)
    setErrors(result.errors)
    if (!result.valid) {
      setMessage({ type: "error", text: "请先修复验证错误" })
      return
    }
    setMessage(null)
    startTransition(async () => {
      const res = await publishSkill(content, { visibility, namespaceType, groupId: namespaceType === "group" ? groupId : null })
      if (res.validationErrors) {
        setErrors(res.validationErrors)
        setMessage({ type: "error", text: "服务端验证失败" })
        return
      }
      if (res.error) {
        setMessage({ type: "error", text: res.error })
        return
      }
      if (res.success) {
        setMessage({ type: "success", text: "✓ 发布成功！正在跳转..." })
        setTimeout(() => router.push("/dashboard/skills"), 1500)
      }
    })
  }, [content, router, visibility, namespaceType, groupId])

  const handleTemplateChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const tpl = TEMPLATES.find((t) => t.label === e.target.value)
    if (tpl) {
      setContent(tpl.value)
      setErrors([])
      setMessage(null)
    }
  }, [])

  const handleEditorChange = useCallback((value: string | undefined) => {
    const v = value ?? ""
    setContent(v)
    const result = validateSkillMd(v)
    setErrors(result.errors)
    if (result.valid && message?.type === "error") {
      setMessage(null)
    }
  }, [message])

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem-3rem)]">
      {/* 顶部标题 */}
      <div className="flex items-center justify-between border-b border-border px-4 py-2 bg-card">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/skills"
            className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            ← 返回 Skill 管理
          </Link>
          <h1 className="font-mono text-sm text-muted-foreground">
            {"// ─── SKILL.md 在线编辑器 ─────────────────"}
          </h1>
        </div>
        <div className="flex gap-1 rounded border border-border bg-background p-1 font-mono text-xs">
          <Link
            href="/dashboard/skills/new"
            className="rounded px-3 py-1 text-muted-foreground hover:text-foreground transition-colors"
          >
            zip 包模式
          </Link>
          <span className="rounded bg-primary/10 px-3 py-1 text-primary">
            Monaco 编辑器模式
          </span>
        </div>
      </div>

      {/* 主体：左右分栏 */}
      <div className="flex flex-1 min-h-0">
        {/* 左侧：编辑器 */}
        <div className="flex flex-col w-1/2 border-r border-border">
          <div className="px-3 py-1.5 border-b border-border bg-muted/30">
            <span className="font-mono text-xs text-muted-foreground">编辑器</span>
          </div>
          <div className="flex-1 min-h-0">
            <MonacoEditor
              height="100%"
              language="markdown"
              theme="vs-dark"
              value={content}
              onChange={handleEditorChange}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: "'JetBrains Mono', monospace",
                lineNumbers: "on",
                wordWrap: "on",
                scrollBeyondLastLine: false,
                padding: { top: 8 },
              }}
            />
          </div>
          {/* 内联错误 */}
          {errors.length > 0 && (
            <div className="border-t border-border bg-destructive/5 px-3 py-2 max-h-32 overflow-auto">
              {errors.map((err, i) => (
                <div key={i} className="font-mono text-xs text-destructive">
                  第 {err.line} 行 [{err.field}]: {err.message}
                  {err.suggestion && (
                    <span className="text-muted-foreground ml-2">💡 {err.suggestion}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 右侧：预览 */}
        <div className="flex flex-col w-1/2">
          <div className="px-3 py-1.5 border-b border-border bg-muted/30">
            <span className="font-mono text-xs text-muted-foreground">实时预览</span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto bg-card">
            <Preview content={content} />
          </div>
        </div>
      </div>

      {/* 底部工具栏 */}
      <div className="flex items-center gap-3 border-t border-border px-4 py-2.5 bg-card">
        <select
          onChange={handleTemplateChange}
          defaultValue={TEMPLATES[0].label}
          className="rounded border border-border bg-muted px-2 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:border-primary"
        >
          {TEMPLATES.map((t) => (
            <option key={t.label} value={t.label}>
              {t.label}
            </option>
          ))}
        </select>

        <button
          onClick={handleValidate}
          className="rounded border border-secondary bg-secondary/10 px-4 py-1.5 font-mono text-xs text-secondary hover:bg-secondary/20 transition-colors"
        >
          验证
        </button>

        <button
          onClick={handlePublish}
          disabled={isPending}
          className="rounded border border-primary bg-primary/10 px-4 py-1.5 font-mono text-xs text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
        >
          {isPending ? "发布中..." : "发布"}
        </button>

        <div className="flex items-center gap-1 rounded border border-border bg-background p-1 font-mono text-xs">
          <button
            type="button"
            onClick={() => setVisibility("PRIVATE")}
            className={`rounded px-2 py-1 ${visibility === "PRIVATE" ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}
          >
            私有
          </button>
          <button
            type="button"
            onClick={() => setVisibility("PUBLIC")}
            className={`rounded px-2 py-1 ${visibility === "PUBLIC" ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}
          >
            公开
          </button>
        </div>

        <div className="flex items-center gap-1 rounded border border-border bg-background p-1 font-mono text-xs">
          <button
            type="button"
            onClick={() => setNamespaceType("user")}
            className={`rounded px-2 py-1 ${namespaceType === "user" ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}
          >
            @{namespaceInfo.username || "未设置"}
          </button>
          <button
            type="button"
            onClick={() => setNamespaceType("group")}
            className={`rounded px-2 py-1 ${namespaceType === "group" ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}
          >
            分组
          </button>
        </div>

        {namespaceType === "group" && (
          <select
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            className="rounded border border-border bg-muted px-2 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:border-primary"
          >
            <option value="">选择分组</option>
            {namespaceInfo.groups.map((group) => (
              <option key={group.id} value={group.id}>@{group.slug} · {group.name}</option>
            ))}
          </select>
        )}

        {/* 状态消息 */}
        {message && (
          <span
            className={`font-mono text-xs ${
              message.type === "success" ? "text-primary" : "text-destructive"
            }`}
          >
            {message.text}
          </span>
        )}

        <div className="flex-1" />
        <span className="font-mono text-xs text-muted-foreground">
          {content.split("\n").length} 行
        </span>
      </div>
    </div>
  )
}
