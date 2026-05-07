import type { ScrapeAdapter, ScrapeSource } from "./types"
import { SkillsMPAdapter } from "./adapters/skillsmp"
import { ClawHubAdapter } from "./adapters/clawhub"
import { TencentAdapter } from "./adapters/tencent"
import { SkillHubClubAdapter } from "./adapters/skillhub-club"

type AdapterFactory = () => ScrapeAdapter

/**
 * 适配器注册表
 *
 * 内置适配器自动注册，社区可通过 registerAdapter() 注册自定义适配器。
 *
 * 使用方式:
 *   import { registerAdapter, createAdapter } from "@/lib/scraper/adapter-registry"
 *
 *   // 注册自定义适配器
 *   registerAdapter("my_source", () => new MyAdapter())
 *
 *   // 创建适配器实例
 *   const adapter = createAdapter("my_source")
 */

const registry = new Map<string, AdapterFactory>()

// 注册内置适配器
registry.set("skillsmp", () => new SkillsMPAdapter())
registry.set("clawhub", () => new ClawHubAdapter())
registry.set("tencent", () => new TencentAdapter())
registry.set("skillhub_club", () => new SkillHubClubAdapter())

/**
 * 注册自定义爬虫适配器
 *
 * @param source - 唯一标识符（小写字母+下划线）
 * @param factory - 适配器工厂函数
 *
 * @example
 * ```ts
 * registerAdapter("my_platform", () => new MyPlatformAdapter())
 * ```
 */
export function registerAdapter(source: string, factory: AdapterFactory): void {
  if (registry.has(source)) {
    console.warn(`[adapter-registry] Overwriting existing adapter: ${source}`)
  }
  registry.set(source, factory)
}

/**
 * 创建适配器实例
 */
export function createAdapter(source: ScrapeSource | string): ScrapeAdapter {
  const factory = registry.get(source)
  if (!factory) {
    throw new Error(
      `Unknown adapter source: "${source}". Available: ${listAdapters().join(", ")}`
    )
  }
  return factory()
}

/**
 * 列出所有已注册的适配器
 */
export function listAdapters(): string[] {
  return Array.from(registry.keys())
}

/**
 * 检查适配器是否已注册
 */
export function hasAdapter(source: string): boolean {
  return registry.has(source)
}
