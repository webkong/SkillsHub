/** 缓存 TTL 常量（秒） */
export const CACHE_TTL = {
  SEARCH: 300,      // 搜索缓存 5 分钟
  RANKINGS: 3600,   // 排名缓存 1 小时
  RATE_LIMIT: 60,   // 速率限制窗口 1 分钟
} as const;
