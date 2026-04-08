import type { ScrapeSource as PrismaScrapeSource } from "@prisma/client";

// ─── 爬取源标识 ─────────────────────────────────────

export type ScrapeSource = "skillsmp" | "clawhub" | "tencent" | "skillhub_club";

export const SCRAPE_SOURCE_MAP: Record<ScrapeSource, PrismaScrapeSource> = {
  skillsmp: "SKILLSMP",
  clawhub: "CLAWHUB",
  tencent: "TENCENT",
  skillhub_club: "SKILLHUB_CLUB",
};

export const PRISMA_SOURCE_MAP: Record<PrismaScrapeSource, ScrapeSource> = {
  SKILLSMP: "skillsmp",
  CLAWHUB: "clawhub",
  TENCENT: "tencent",
  SKILLHUB_CLUB: "skillhub_club",
};

// ─── 原始爬取数据 ───────────────────────────────────

export interface RawSkillItem {
  name: string;
  description?: string;
  author?: string;
  authorAvatar?: string;
  version?: string;
  stars?: number;
  downloads?: number;
  category?: string;
  githubUrl?: string;
  tags?: string[];
  highlighted?: boolean;
  favorites?: number;
  updatedAt?: string;
  sourceUrl: string;
}

// ─── 标准化后的数据 ─────────────────────────────────

export interface NormalizedSkill {
  name: string;
  slug: string;
  description: string;
  githubUrl: string | null;
  version: string | null;
  author: string | null;
  authorAvatar: string | null;
  categorySlug: string | null;
  ratingAvg: number;
  stars: number;
  downloads: number;
  source: ScrapeSource;
  isComplete: boolean;
}

// ─── 爬取进度 ───────────────────────────────────────

export interface ScrapeProgress {
  processed: number;
  total: number;
  currentPage?: number;
}

// ─── 同步模式 ───────────────────────────────────────

export type ScrapeMode = "full" | "incremental";

// ─── 爬取配置 ───────────────────────────────────────

export interface ScrapeOptions {
  mode: ScrapeMode;
}

// ─── 适配器接口 ─────────────────────────────────────

export interface ScrapeAdapter {
  source: ScrapeSource;
  scrape(
    onProgress: (p: ScrapeProgress) => void,
    options?: ScrapeOptions
  ): AsyncGenerator<RawSkillItem[]>;
  dispose(): Promise<void>;
}

// ─── 去重结果 ───────────────────────────────────────

export interface DedupeResult {
  action: "insert" | "skip" | "merge";
  reason?: string;
}

// ─── 去重统计 ───────────────────────────────────────

export interface DedupeStats {
  totalCount: number;
  insertedCount: number;
  skippedCount: number;
  mergedCount: number;
}

// ─── 任务进度 ───────────────────────────────────────

export interface ScrapeJobProgress {
  status: "pending" | "running" | "completed" | "failed";
  processedCount: number;
  totalCount: number;
  insertedCount: number;
  skippedCount: number;
  mergedCount: number;
  errorMessage?: string;
}
