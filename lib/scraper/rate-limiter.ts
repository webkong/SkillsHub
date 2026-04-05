import { redis } from "@/lib/redis";
import type { ScrapeSource } from "./types";

const DEFAULT_INTERVAL_MS = 2000;
const MAX_BACKOFF_MS = 60000;

function rateKey(source: ScrapeSource) {
  return `scrape:rate:${source}`;
}

function backoffKey(source: ScrapeSource) {
  return `scrape:backoff:${source}`;
}

/**
 * 等待直到可以发送请求，返回实际等待时间(ms)
 */
export async function acquire(source: ScrapeSource): Promise<number> {
  const key = rateKey(source);
  const now = Date.now();
  const lastStr = await redis.get(key);
  const last = lastStr ? parseInt(lastStr, 10) : 0;

  // 检查是否有退避
  const bKey = backoffKey(source);
  const backoffStr = await redis.get(bKey);
  const interval = backoffStr
    ? Math.max(parseInt(backoffStr, 10), DEFAULT_INTERVAL_MS)
    : DEFAULT_INTERVAL_MS;

  const elapsed = now - last;
  const waitTime = Math.max(0, interval - elapsed);

  if (waitTime > 0) {
    await new Promise((r) => setTimeout(r, waitTime));
  }

  await redis.set(key, String(Date.now()));
  return waitTime;
}

/**
 * 触发指数退避（收到 429 时调用）
 */
export async function backoff(source: ScrapeSource): Promise<void> {
  const bKey = backoffKey(source);
  const currentStr = await redis.get(bKey);
  const current = currentStr ? parseInt(currentStr, 10) : DEFAULT_INTERVAL_MS;
  const next = Math.min(current * 2, MAX_BACKOFF_MS);
  // 退避值保留 5 分钟后自动过期
  await redis.set(bKey, String(next), "EX", 300);
}

/**
 * 重置退避（成功请求后调用）
 */
export async function resetBackoff(source: ScrapeSource): Promise<void> {
  await redis.del(backoffKey(source));
}
