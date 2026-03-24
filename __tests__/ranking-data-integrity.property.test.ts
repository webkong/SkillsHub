/**
 * Feature: skillshub, Property 7: 榜单数据完整性
 *
 * For any 榜单条目，应包含排名、名称、描述摘要和对应指标数值，且榜单长度不超过 50。
 *
 * Validates: Requirements 3.2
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

import { prisma } from "@/lib/db";
import { redis } from "@/lib/redis";
import { GET } from "@/app/api/rankings/route";
import { NextRequest } from "next/server";

// --- Generators ---

const dimensionArb = fc.constantFrom("downloads", "rating", "newest");

const skillDbRecordArb = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 60 }),
  slug: fc.string({ minLength: 1, maxLength: 60 }),
  description: fc.string({ minLength: 1, maxLength: 300 }),
  downloads: fc.nat({ max: 100000 }),
  ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
  ratingCount: fc.nat({ max: 10000 }),
  createdAt: fc.date({ min: new Date("2020-01-01"), max: new Date("2025-12-31") }),
  author: fc.record({
    name: fc.option(fc.string({ minLength: 1, maxLength: 30 }), { nil: null }),
    email: fc.emailAddress(),
  }),
});

const limitArb = fc.integer({ min: 1, max: 80 });

describe("Feature: skillshub, Property 7: 榜单数据完整性", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(redis.get).mockResolvedValue(null);
  });

  it("每个榜单条目包含 rank、name、description 和对应指标数值，且长度 ≤ 50", async () => {
    await fc.assert(
      fc.asyncProperty(
        dimensionArb,
        fc.array(skillDbRecordArb, { minLength: 0, maxLength: 60 }),
        limitArb,
        async (dimension, dbSkills, rawLimit) => {
          vi.mocked(prisma.skill.findMany).mockResolvedValue(
            dbSkills.slice(0, Math.min(50, Math.max(1, rawLimit))) as any
          );

          const url = `http://localhost:3000/api/rankings?dimension=${dimension}&limit=${rawLimit}`;
          const request = new NextRequest(url);
          const response = await GET(request);
          const data = await response.json();

          // 榜单长度不超过 50
          expect(data.items.length).toBeLessThanOrEqual(50);

          for (const item of data.items) {
            // rank: 正整数
            expect(typeof item.rank).toBe("number");
            expect(item.rank).toBeGreaterThanOrEqual(1);

            // name: 非空字符串
            expect(typeof item.name).toBe("string");
            expect(item.name.length).toBeGreaterThan(0);

            // description: 非空字符串
            expect(typeof item.description).toBe("string");
            expect(item.description.length).toBeGreaterThan(0);

            // 对应指标数值存在
            if (dimension === "downloads") {
              expect(typeof item.downloads).toBe("number");
              expect(item.downloads).toBeGreaterThanOrEqual(0);
            } else if (dimension === "rating") {
              expect(typeof item.ratingAvg).toBe("number");
              expect(item.ratingAvg).toBeGreaterThanOrEqual(0);
              expect(item.ratingAvg).toBeLessThanOrEqual(5);
            } else if (dimension === "newest") {
              expect(item.createdAt).toBeDefined();
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("rank 从 1 开始连续递增", async () => {
    await fc.assert(
      fc.asyncProperty(
        dimensionArb,
        fc.array(skillDbRecordArb, { minLength: 1, maxLength: 30 }),
        async (dimension, dbSkills) => {
          vi.mocked(prisma.skill.findMany).mockResolvedValue(dbSkills as any);

          const url = `http://localhost:3000/api/rankings?dimension=${dimension}`;
          const request = new NextRequest(url);
          const response = await GET(request);
          const data = await response.json();

          for (let i = 0; i < data.items.length; i++) {
            expect(data.items[i].rank).toBe(i + 1);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
