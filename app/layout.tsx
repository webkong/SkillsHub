import type { Metadata } from "next"
import { Providers } from "@/components/providers"
import { Navbar } from "@/components/navbar"
import "./globals.css"

export const metadata: Metadata = {
  title: "SkillsHub - AI Agent Skills 市场",
  description: "发现、安装、管理 AI Agent Skills 的一站式平台",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN" className="dark">
      <body>
        <Providers>
          <Navbar />
          <main className="pt-14 pb-16 md:pb-0">{children}</main>
        </Providers>
      </body>
    </html>
  )
}
