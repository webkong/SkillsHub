"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useI18n } from "@/lib/i18n/context"

interface SearchSuggestion {
  id: string
  name: string
  slug: string
}

interface SearchBarProps {
  placeholder?: string
  onSearch: (query: string) => void
  suggestions?: SearchSuggestion[]
  showTerminalPrefix?: boolean
}

export function SearchBar({
  placeholder,
  onSearch,
  showTerminalPrefix = true,
}: SearchBarProps) {
  const { t } = useI18n()
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // 防抖请求搜索建议
  const fetchSuggestions = useCallback((q: string) => {
    if (timerRef.current) clearTimeout(timerRef.current)

    if (!q.trim()) {
      setSuggestions([])
      setOpen(false)
      return
    }

    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggestions?q=${encodeURIComponent(q.trim())}`)
        if (!res.ok) return
        const data = await res.json()
        setSuggestions(data.suggestions || [])
        setOpen((data.suggestions || []).length > 0)
      } catch {
        // 静默失败
      }
    }, 300)
  }, [])

  const handleChange = (value: string) => {
    setQuery(value)
    setActiveIndex(-1)
    fetchSuggestions(value)
  }

  const submit = (q: string) => {
    const trimmed = q.trim()
    if (!trimmed) return
    setOpen(false)
    onSearch(trimmed)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        router.push(`/search?q=${encodeURIComponent(suggestions[activeIndex].name)}`)
        setOpen(false)
      } else {
        submit(query)
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiveIndex((i) => (i < suggestions.length - 1 ? i + 1 : 0))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveIndex((i) => (i > 0 ? i - 1 : suggestions.length - 1))
    } else if (e.key === "Escape") {
      setOpen(false)
    }
  }

  // 点击外部关闭
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [])

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div className="flex items-center gap-2 px-4 py-3 rounded border border-border bg-card font-mono text-sm hover:border-primary/50 transition-colors focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
        {showTerminalPrefix && (
          <>
            <span className="text-primary select-none">$</span>
            <span className="text-muted-foreground select-none">search &gt;</span>
          </>
        )}
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder={placeholder || t.nav.searchPlaceholder}
          className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground/50"
        />
      </div>

      {/* 搜索建议下拉 */}
      {open && suggestions.length > 0 && (
        <ul className="absolute z-50 mt-1 w-full rounded border border-border bg-card shadow-lg overflow-hidden">
          {suggestions.map((item, i) => (
            <li key={item.id}>
              <button
                type="button"
                onMouseDown={() => {
                  router.push(`/search?q=${encodeURIComponent(item.name)}`)
                  setOpen(false)
                }}
                onMouseEnter={() => setActiveIndex(i)}
                className={`w-full px-4 py-2 text-left font-mono text-sm transition-colors ${
                  i === activeIndex
                    ? "bg-muted text-primary"
                    : "text-foreground hover:bg-muted/50"
                }`}
              >
                <span className="text-muted-foreground mr-2">›</span>
                {item.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
