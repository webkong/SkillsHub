"use client"

import { useState } from "react"
import { useI18n } from "@/lib/i18n/context"

const PKG_MANAGERS = ["npm", "pnpm", "bun"] as const
type PkgManager = (typeof PKG_MANAGERS)[number]

const INSTALL_COMMANDS: Record<PkgManager, string> = {
  npm: "npx skillshub add quincygunter/summarize",
  pnpm: "pnpm dlx skillshub add quincygunter/summarize",
  bun: "bunx skillshub add quincygunter/summarize",
}

export function InstallGuide() {
  const { t } = useI18n()
  const [active, setActive] = useState<PkgManager>("npm")
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(INSTALL_COMMANDS[active])
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="rounded-xl border border-border bg-card/80 backdrop-blur-sm p-5 shadow-sm">
      <p className="text-sm text-foreground/80 mb-4">{t.installGuide.title}</p>

      <div className="flex items-center justify-between mb-3">
        <span className="text-xs text-muted-foreground">{t.installGuide.subtitle}</span>
        <div className="flex gap-1">
          {PKG_MANAGERS.map((pm) => (
            <button
              key={pm}
              onClick={() => setActive(pm)}
              className={`rounded-full px-3 py-0.5 text-xs font-mono transition-colors ${
                active === pm
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {pm}
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={handleCopy}
        className="w-full rounded-lg border border-border bg-muted/50 px-4 py-2.5 text-left font-mono text-sm text-foreground hover:border-primary/50 transition-colors relative group"
      >
        <span>{INSTALL_COMMANDS[active]}</span>
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
          {copied ? t.common.copied : t.common.copy}
        </span>
      </button>
    </div>
  )
}
