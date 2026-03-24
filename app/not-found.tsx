import { TerminalWindow } from "@/components/terminal/terminal-window"

export default function NotFound() {
  return (
    <div className="flex items-center justify-center min-h-[60vh] px-4">
      <TerminalWindow title="404" className="max-w-lg w-full">
        <div className="space-y-2">
          <p>
            <span className="text-primary">$</span> skillshub find page
          </p>
          <p className="text-destructive">
            &gt; Error: Page not found (404)
          </p>
          <p className="text-muted-foreground">
            &gt; 试试搜索你想找的内容...
          </p>
          <div className="pt-3">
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
