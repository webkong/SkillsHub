"use client"

import { useState } from "react"
import { signIn } from "next-auth/react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Github, Loader2 } from "lucide-react"
import { useI18n } from "@/lib/i18n/context"

export default function LoginPage() {
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl") || "/"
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
      const res = await signIn("credentials", {
        email,
        password,
        callbackUrl,
        redirect: false,
      })

      if (res?.error) {
        setError(t.auth.emailOrPasswordError)
      } else if (res?.url) {
        window.location.href = res.url
      }
    } catch {
      setError(t.auth.loginFailed)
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
              ~/auth/login
            </span>
          </div>

          {/* 表单内容 */}
          <div className="p-6">
            <p className="mb-6 font-mono text-sm text-primary">
              $ skillshub login
            </p>

            {error && (
              <div className="mb-4 rounded border border-destructive/50 bg-destructive/10 px-3 py-2 font-mono text-xs text-destructive">
                &gt; Error: {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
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
                  placeholder="••••••"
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
                  t.common.login
                )}
              </button>
            </form>

            {/* 分隔线 */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-border" />
              <span className="font-mono text-xs text-muted-foreground">
                // OR
              </span>
              <div className="h-px flex-1 bg-border" />
            </div>

            {/* GitHub OAuth */}
            <button
              onClick={() => signIn("github", { callbackUrl })}
              className="flex h-9 w-full items-center justify-center gap-2 rounded border border-border font-mono text-sm text-foreground transition-colors hover:bg-muted"
            >
              <Github className="h-4 w-4" />
              {t.auth.githubLogin}
            </button>

            {/* 注册链接 */}
            <p className="mt-5 text-center font-mono text-xs text-muted-foreground">
              {t.auth.noAccount}
              <Link
                href="/auth/register"
                className="text-primary hover:underline"
              >
                {t.common.register}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
