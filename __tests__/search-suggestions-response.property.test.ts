/**
 * Feature: skillshub, Property 3: 搜索建议响应
 *
 * For any 非空搜索前缀输入，搜索建议 API 应返回一个非空的建议列表，
 * 且每个建议项包含该前缀子串。
 *
 * Validates: Requirements 1.4
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fc from "fast-check";

vi.mock("@/lib/db", () => ({
  prisma: {
    skill: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/redis", () => ({
  redis: {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue("OK"),
  },
}));

import { GET } from "@/app/api/search/suggestions/route";
import { prisma } from "@/lib/db";
import { NextRequest } from "next/server";

// --- Generators ---

/** 生成非空的搜索前缀（仅字母数字，避免正则特殊字符干扰） */
const searchPrefixArb = fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff]{1,10}$/);

/** 根据前缀生成包含该前缀的 skill 名称 */
function skillNameContainingPrefix(prefix: string) {
  return fc.tuple(
    fc.string({ minLength: 0, maxLength: 10 }),
    fc.string({ minLength: 0, maxLength: 10 })
  ).map(([before, after]) => `${before}${prefix}${after}`);
}

/** 生成一个包含指定前缀的 skill 记录 */
function skillRecordArb(prefix: string) {
  return fc.record({
    id: fc.uuid(),
    name: skillNameContainingPrefix(prefix),
    slug: fc.string({ minLength: 1, maxLength: 30 }).map((s) =>
      s.replace(/[^a-z0-9-]/gi, "x").toLowerCase()
    ),
  });
}

describe("Feature: skillshub, Property 3: 搜索建议响应", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("对于任意非空前缀，当数据库有匹配数据时，返回非空建议列表且每项 name 包含该前缀（不区分大小写）", async () => {
    await fc.assert(
      fc.asyncProperty(
        searchPrefixArb,
        fc.integer({ min: 1, max: 8 }),
        async (prefix, count) => {
          // 为当前前缀生成匹配的 skill 记录
          const skills = await fc.sample(skillRecordArb(prefix), count);

          // Mock Prisma 返回这些匹配记录
          vi.mocked(prisma.skill.findMany).mockResolvedValue(skills as any);

          // 构造请求
          const url = `http://localhost:3000/api/search/suggestions?q=${encodeURIComponent(prefix)}`;
          const request = new NextRequest(url);

          const response = await GET(request);
          const data = await response.json();

          // 属性 1：建议列表非空
          expect(data.suggestions.length).toBeGreaterThan(0);

          // 属性 2：每个建议项的 name 包含搜索前缀（不区分大小写）
          const lowerPrefix = prefix.toLowerCase();
          for (const suggestion of data.suggestions) {
            expect(suggestion.name.toLowerCase()).toContain(lowerPrefix);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
