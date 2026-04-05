import type { Metadata } from "next"
import { Providers } from "@/components/providers"
import { Navbar } from "@/components/navbar"
import "./globals.css"

export const metadata: Metadata = {
  title: "SkillsHub - AI Agent Skills Marketplace",
  description: "Discover, install, and manage AI Agent Skills in one place",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body>
        <Providers>
          <Navbar />
          <main className="pt-14 pb-16 md:pb-0">{children}</main>
        </Providers>
      </body>
    </html>
  )
}
