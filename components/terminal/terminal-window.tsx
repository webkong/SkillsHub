import { cn } from "@/lib/utils"

interface TerminalWindowProps {
  title?: string
  children: React.ReactNode
  className?: string
}

export function TerminalWindow({ title, children, className }: TerminalWindowProps) {
  return (
    <div className={cn("rounded border border-border bg-card overflow-hidden", className)}>
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-muted/50">
        <div className="flex gap-1.5">
          <span className="w-3 h-3 rounded-full bg-[#ff5f57]" />
          <span className="w-3 h-3 rounded-full bg-[#febc2e]" />
          <span className="w-3 h-3 rounded-full bg-[#28c840]" />
        </div>
        {title && (
          <span className="ml-2 text-xs text-muted-foreground font-mono">{title}</span>
        )}
      </div>
      <div className="p-4 font-mono text-sm">{children}</div>
    </div>
  )
}
