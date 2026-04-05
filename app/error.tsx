"use client"

import { TerminalWindow } from "@/components/terminal/terminal-window"
import { useI18n } from "@/lib/i18n/context"

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { t } = useI18n()

  return (
    <div className="flex items-center justify-center min-h-[60vh] px-4">
      <TerminalWindow title="error" className="max-w-lg w-full">
        <div className="space-y-2">
          <p>
            <span className="text-primary">$</span> skillshub run
          </p>
          <p className="text-destructive">
            &gt; Error: {error.message || t.error.unknown}
          </p>
          {error.digest && (
            <p className="text-muted-foreground text-xs">
              digest: {error.digest}
            </p>
          )}
          <div className="flex gap-3 pt-3">
            <button
              onClick={reset}
              className="px-3 py-1.5 text-xs font-mono bg-primary text-primary-foreground rounded hover:opacity-90 transition-opacity"
            >
              $ retry
            </button>
            <a
              href="/"
              className="px-3 py-1.5 text-xs font-mono border border-border rounded text-muted-foreground hover:text-foreground transition-colors"
            >
              $ cd ~
            </a>
          </div>
        </div>
      </TerminalWindow>
    </div>
  )
}
