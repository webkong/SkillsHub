"use client"

import { useEffect, useRef, useState } from "react"
import { TerminalWindow } from "./terminal-window"

interface TerminalCommand {
  text: string
  type: "command" | "output" | "success"
  delay?: number
}

interface TerminalHeroProps {
  commands: TerminalCommand[]
  typingSpeed?: number
  cursorBlink?: boolean
}

interface DisplayLine {
  text: string
  type: TerminalCommand["type"]
}

export function TerminalHero({
  commands,
  typingSpeed = 50,
  cursorBlink = true,
}: TerminalHeroProps) {
  const [lines, setLines] = useState<DisplayLine[]>([])
  const [currentText, setCurrentText] = useState("")
  const [isTyping, setIsTyping] = useState(false)
  const [done, setDone] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false

    async function run() {
      for (let i = 0; i < commands.length; i++) {
        if (cancelled) return
        const cmd = commands[i]
        const delay = cmd.delay ?? (cmd.type === "command" ? 0 : 300)

        if (delay > 0) await sleep(delay)
        if (cancelled) return

        if (cmd.type === "command") {
          // 打字机效果
          setIsTyping(true)
          for (let j = 0; j <= cmd.text.length; j++) {
            if (cancelled) return
            setCurrentText(cmd.text.slice(0, j))
            await sleep(typingSpeed)
          }
          setIsTyping(false)
          setCurrentText("")
          setLines((prev) => [...prev, { text: cmd.text, type: cmd.type }])
        } else {
          // output/success 直接显示
          setLines((prev) => [...prev, { text: cmd.text, type: cmd.type }])
        }
      }
      if (!cancelled) setDone(true)
    }

    run()
    return () => { cancelled = true }
  }, [commands, typingSpeed])

  // 自动滚动到底部
  useEffect(() => {
    containerRef.current?.scrollTo(0, containerRef.current.scrollHeight)
  }, [lines, currentText])

  return (
    <TerminalWindow title="skillshub" className="w-full max-w-2xl mx-auto">
      <div ref={containerRef} className="min-h-[200px] max-h-[300px] overflow-y-auto space-y-1">
        {lines.map((line, i) => (
          <Line key={i} text={line.text} type={line.type} />
        ))}

        {/* 正在打字的行 */}
        {isTyping && (
          <div className="flex">
            <span className="text-primary mr-2 select-none">$</span>
            <span className="text-foreground">{currentText}</span>
            <Cursor blink={false} />
          </div>
        )}

        {/* 完成后的闪烁光标 */}
        {done && cursorBlink && (
          <div className="flex">
            <span className="text-primary mr-2 select-none">$</span>
            <Cursor blink />
          </div>
        )}
      </div>
    </TerminalWindow>
  )
}

function Line({ text, type }: DisplayLine) {
  if (type === "command") {
    return (
      <div className="flex">
        <span className="text-primary mr-2 select-none">$</span>
        <span className="text-foreground">{text}</span>
      </div>
    )
  }
  if (type === "success") {
    return <div className="text-primary">{text}</div>
  }
  return <div className="text-muted-foreground">{text}</div>
}

function Cursor({ blink }: { blink: boolean }) {
  return (
    <span
      className={`inline-block w-2 h-4 bg-primary ml-0.5 translate-y-0.5 ${
        blink ? "animate-pulse" : ""
      }`}
    />
  )
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export const defaultHeroCommands: TerminalCommand[] = [
  { text: 'skillshub search "帮我做PPT"', type: "command" },
  { text: "> 正在搜索匹配的 Skills...", type: "output", delay: 400 },
  { text: "✓ 找到 12 个匹配 Skills", type: "success", delay: 800 },
  { text: "skillshub install @ppt-master", type: "command", delay: 600 },
  { text: "> 安装成功 ✓", type: "success", delay: 500 },
]
