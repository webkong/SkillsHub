"use client"

import Link from "next/link"
import { useState } from "react"
import { useSession, signOut } from "next-auth/react"
import {
  Search,
  Menu,
  X,
  LayoutGrid,
  Trophy,
  Layers,
  Home,
  User,
} from "lucide-react"
import { useI18n } from "@/lib/i18n/context"
import { LanguageSwitcher } from "@/components/language-switcher"

export function Navbar() {
  const { data: session } = useSession()
  const { t } = useI18n()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const navLinks = [
    { href: "/categories", label: t.nav.categories, icon: LayoutGrid },
    { href: "/rankings", label: t.nav.rankings, icon: Trophy },
    { href: "/stacks", label: t.nav.stacks, icon: Layers },
  ]

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      window.location.href = `/search?q=${encodeURIComponent(searchQuery.trim())}`
    }
  }

  return (
    <>
      {/* 顶部导航栏 */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
        <nav className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
          {/* Logo */}
          <Link href="/" className="flex shrink-0 items-center gap-2 font-mono text-sm font-semibold text-primary">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" />
            SkillsHub
          </Link>

          {/* 搜索框 - 桌面端 */}
          <form onSubmit={handleSearch} className="hidden flex-1 md:block">
            <div className="relative max-w-md">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">
                $ search &gt;
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.nav.searchPlaceholder}
                className="h-8 w-full rounded border border-border bg-muted/50 pl-[5.5rem] pr-8 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button type="submit" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <Search className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          {/* 桌面端导航链接 */}
          <div className="hidden items-center gap-1 md:flex">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* 语言切换 + 登录/用户 */}
          <div className="hidden items-center gap-2 md:flex">
            <LanguageSwitcher />
            {session?.user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/dashboard"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground"
                >
                  {session.user.name?.[0]?.toUpperCase() || session.user.email?.[0]?.toUpperCase() || "U"}
                </Link>
                <button
                  onClick={() => signOut()}
                  className="rounded px-2 py-1 font-mono text-xs text-muted-foreground hover:text-foreground"
                >
                  {t.common.logout}
                </button>
              </div>
            ) : (
              <Link
                href="/auth/login"
                className="rounded border border-primary px-3 py-1 font-mono text-xs text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                {t.common.login}
              </Link>
            )}
          </div>

          {/* 移动端汉堡按钮 */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="ml-auto md:hidden text-muted-foreground hover:text-foreground"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </nav>

        {/* 移动端展开菜单 */}
        {mobileOpen && (
          <div className="border-t border-border bg-background/95 backdrop-blur-md md:hidden">
            {/* 移动端搜索框 */}
            <form onSubmit={handleSearch} className="px-4 py-3">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">
                  $ search &gt;
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.nav.searchPlaceholder}
                  className="h-9 w-full rounded border border-border bg-muted/50 pl-[5.5rem] pr-8 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </form>

            {/* 移动端导航链接 */}
            <div className="flex flex-col px-4 pb-3">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded px-3 py-2 font-mono text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <link.icon className="h-4 w-4" />
                  {link.label}
                </Link>
              ))}

              {/* 语言切换 - 移动端 */}
              <div className="flex items-center gap-2 rounded px-3 py-2">
                <LanguageSwitcher />
              </div>

              {session?.user ? (
                <>
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 rounded px-3 py-2 font-mono text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <User className="h-4 w-4" />
                    {t.nav.dashboard}
                  </Link>
                  <button
                    onClick={() => { signOut(); setMobileOpen(false) }}
                    className="flex items-center gap-2 rounded px-3 py-2 text-left font-mono text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {t.common.logout}
                  </button>
                </>
              ) : (
                <Link
                  href="/auth/login"
                  onClick={() => setMobileOpen(false)}
                  className="mt-1 rounded border border-primary px-3 py-2 text-center font-mono text-sm text-primary hover:bg-primary hover:text-primary-foreground"
                >
                  {t.common.login}
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 移动端底部 Tab 导航 */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex border-t border-border bg-background/90 backdrop-blur-md md:hidden">
        {[
          { href: "/", label: t.nav.home, icon: Home },
          { href: "/categories", label: t.nav.categories, icon: LayoutGrid },
          { href: "/rankings", label: t.nav.rankings, icon: Trophy },
          { href: "/stacks", label: t.nav.stacks, icon: Layers },
          { href: session?.user ? "/dashboard" : "/auth/login", label: session?.user ? t.nav.mine : t.common.login, icon: User },
        ].map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className="flex flex-1 flex-col items-center gap-0.5 py-2 text-muted-foreground transition-colors hover:text-primary"
          >
            <tab.icon className="h-4 w-4" />
            <span className="text-[10px]">{tab.label}</span>
          </Link>
        ))}
      </nav>
    </>
  )
}
