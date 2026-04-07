"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import {
  LayoutDashboard,
  Heart,
  Bell,
  Package,
  Bug,
  UserCog,
  Menu,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/context"
import type { LucideIcon } from "lucide-react"

interface SidebarProps {
  user: {
    name: string | null
    email: string | null
    image: string | null
    role: string
  }
}

interface MenuItem {
  href: string
  label: string
  icon: LucideIcon
  roles?: string[]
}

function useMenuItems(): MenuItem[] {
  const { t } = useI18n()
  return [
    { href: "/dashboard", label: t.dashboard.sidebarOverview, icon: LayoutDashboard },
    { href: "/dashboard/favorites", label: t.dashboard.sidebarFavorites, icon: Heart },
    { href: "/dashboard/subscriptions", label: t.dashboard.sidebarSubscriptions, icon: Bell },
    { href: "/dashboard/skills", label: t.dashboard.sidebarSkills, icon: Package, roles: ["DEVELOPER", "ADMIN"] },
    { href: "/dashboard/scrape", label: t.dashboard.sidebarScrape, icon: Bug, roles: ["ADMIN"] },
    { href: "/dashboard/profile", label: t.dashboard.sidebarProfile, icon: UserCog },
  ]
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard"
  return pathname.startsWith(href)
}

function getVisibleItems(items: MenuItem[], role: string): MenuItem[] {
  return items.filter((item) => !item.roles || item.roles.includes(role))
}

export function Sidebar({ user }: SidebarProps) {
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const menuItems = useMenuItems()
  const visibleItems = getVisibleItems(menuItems, user.role)

  const avatar = user.image ? (
    <img src={user.image} alt="" className="h-8 w-8 rounded-full object-cover" />
  ) : (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
      {(user.name?.[0] || user.email?.[0] || "U").toUpperCase()}
    </div>
  )

  const userInfo = (
    <div className="flex items-center gap-3 p-4 border-b border-border">
      {avatar}
      <div className="min-w-0 flex-1">
        <p className="font-mono text-sm text-primary truncate">
          {user.name || user.email || "用户"}
        </p>
        <p className="font-mono text-xs text-muted-foreground">{user.role}</p>
      </div>
    </div>
  )

  const navList = (onClick?: () => void) => (
    <nav className="flex-1 p-2 space-y-0.5">
      {visibleItems.map((item) => {
        const active = isActive(pathname, item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClick}
            className={cn(
              "flex items-center gap-3 rounded px-3 py-2 font-mono text-sm transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {item.label}
          </Link>
        )
      })}
    </nav>
  )

  return (
    <>
      {/* 桌面端固定侧边栏 */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-border bg-card">
        {userInfo}
        {navList()}
      </aside>

      {/* 移动端汉堡按钮 */}
      <button
        onClick={() => setDrawerOpen(true)}
        className="fixed left-4 top-[3.75rem] z-40 flex h-9 w-9 items-center justify-center rounded border border-border bg-background/90 backdrop-blur-sm md:hidden"
        aria-label="打开菜单"
      >
        <Menu className="h-4 w-4" />
      </button>

      {/* 移动端抽屉遮罩 */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* 移动端抽屉菜单 */}
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-full w-64 flex-col border-r border-border bg-card transition-transform duration-200 md:hidden",
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <span className="font-mono text-sm font-semibold text-primary">Dashboard</span>
          <button
            onClick={() => setDrawerOpen(false)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="关闭菜单"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {userInfo}
        {navList(() => setDrawerOpen(false))}
      </aside>
    </>
  )
}

// 导出纯函数供属性测试使用
export { isActive, getVisibleItems }
export type { MenuItem }
