"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { useI18n } from "@/lib/i18n/context"

export default function RegisterPage() {
  const router = useRouter()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const { t } = useI18n()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, name }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || t.auth.registerError)
        return
      }

      router.push("/auth/login")
    } catch {
      setError(t.auth.registerFailed)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 pt-14">
      <div className="w-full max-w-md">
        {/* 终端窗口 */}
        <div className="rounded border border-border bg-card">
          {/* 标题栏 */}
          <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" />
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
            <span className="ml-2 font-mono text-xs text-muted-foreground">
              ~/auth/register
            </span>
          </div>

          {/* 表单内容 */}
          <div className="p-6">
            <p className="mb-6 font-mono text-sm text-primary">
              $ skillshub register
            </p>

            {error && (
              <div className="mb-4 rounded border border-destructive/50 bg-destructive/10 px-3 py-2 font-mono text-xs text-destructive">
                &gt; Error: {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block font-mono text-xs text-muted-foreground">
                  $ name &gt;
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.auth.namePlaceholder}
                  className="h-9 w-full rounded border border-border bg-muted/50 px-3 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-mono text-xs text-muted-foreground">
                  $ email &gt;
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  className="h-9 w-full rounded border border-border bg-muted/50 px-3 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-mono text-xs text-muted-foreground">
                  $ password &gt;
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder={t.auth.passwordPlaceholder}
                  className="h-9 w-full rounded border border-border bg-muted/50 px-3 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex h-9 w-full items-center justify-center rounded bg-primary font-mono text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  t.common.register
                )}
              </button>
            </form>

            {/* 登录链接 */}
            <p className="mt-5 text-center font-mono text-xs text-muted-foreground">
              {t.auth.hasAccount}
              <Link
                href="/auth/login"
                className="text-primary hover:underline"
              >
                {t.common.login}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
