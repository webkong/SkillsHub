"use client"

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react"
import type { Locale, Messages } from "./types"
import { zh } from "./zh"
import { en } from "./en"

const STORAGE_KEY = "skillshub-locale"

const messages: Record<Locale, Messages> = { zh, en }

function detectLocale(): Locale {
  // 优先读取用户选择
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === "zh" || saved === "en") return saved
  }
  // 根据浏览器语言自动选择
  if (typeof navigator !== "undefined") {
    const lang = navigator.language || ""
    if (lang.startsWith("zh")) return "zh"
  }
  return "en"
}

interface I18nContextValue {
  locale: Locale
  t: Messages
  setLocale: (locale: Locale) => void
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  t: en,
  setLocale: () => {},
})

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en")
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setLocaleState(detectLocale())
    setMounted(true)
  }, [])

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l)
    localStorage.setItem(STORAGE_KEY, l)
    document.documentElement.lang = l === "zh" ? "zh-CN" : "en"
  }, [])

  // SSR 阶段使用默认值，避免 hydration mismatch
  const t = messages[mounted ? locale : "en"]

  return (
    <I18nContext.Provider value={{ locale: mounted ? locale : "en", t, setLocale }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  return useContext(I18nContext)
}
