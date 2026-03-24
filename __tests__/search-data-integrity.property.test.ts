/**
 * Feature: skillshub, Property 2: 搜索结果数据完整性
 *
 * For any 搜索结果中的 Skill 条目，该条目必须包含 Skill 名称、描述摘要、下载量和评分四个非空字段。
 *
 * Validates: Requirements 1.2
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fc from "fast-check";

const { mockEmbeddingsCreate } = vi.hoisted(() => ({
  mockEmbeddingsCreate: vi.fn(),
}));

vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(() => ({
    embeddings: { create: mockEmbeddingsCreate },
  })),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRawUnsafe: vi.fn(),
    skill: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

vi.mock("@/lib/redis", () => ({
  redis: {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue("OK"),
  },
}));

import { searchSkills } from "@/lib/search";
import { prisma } from "@/lib/db";

// --- Generators ---

const searchResultWithSimilarityArb = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 50 }),
  description: fc.string({ minLength: 1, maxLength: 200 }),
  downloads: fc.nat({ max: 100000 }),
  ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
  similarity: fc.double({ min: 0, max: 1, noNaN: true }),
});

const searchResultKeywordArb = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 50 }),
  description: fc.string({ minLength: 1, maxLength: 200 }),
  downloads: fc.nat({ max: 100000 }),
  ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
});

describe("Feature: skillshub, Property 2: 搜索结果数据完整性", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("向量搜索路径：每个结果包含 name、description、downloads、ratingAvg 非空字段", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(searchResultWithSimilarityArb, { minLength: 1, maxLength: 20 }),
        async (rawResults) => {
          process.env.OPENAI_API_KEY = "test-key";

          mockEmbeddingsCreate.mockResolvedValue({
            data: [{ embedding: new Array(1536).fill(0.1) }],
          });

          const sorted = [...rawResults].sort(
            (a, b) => b.similarity - a.similarity
          );

          vi.mocked(prisma.$queryRawUnsafe)
            .mockResolvedValueOnce(sorted)
            .mockResolvedValueOnce([{ count: BigInt(rawResults.length) }]);

          const response = await searchSkills("test query", 1, 20);

          for (const result of response.results) {
            // name 必须是非空字符串
            expect(typeof result.name).toBe("string");
            expect(result.name.length).toBeGreaterThan(0);

            // description 必须是非空字符串
            expect(typeof result.description).toBe("string");
            expect(result.description.length).toBeGreaterThan(0);

            // downloads 必须是非负数
            expect(typeof result.downloads).toBe("number");
            expect(result.downloads).toBeGreaterThanOrEqual(0);

            // ratingAvg 必须是数字且在 [0, 5] 范围内
            expect(typeof result.ratingAvg).toBe("number");
            expect(result.ratingAvg).toBeGreaterThanOrEqual(0);
            expect(result.ratingAvg).toBeLessThanOrEqual(5);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("关键词搜索路径：每个结果包含 name、description、downloads、ratingAvg 非空字段", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(searchResultKeywordArb, { minLength: 1, maxLength: 20 }),
        async (rawResults) => {
          delete process.env.OPENAI_API_KEY;

          const sorted = [...rawResults].sort(
            (a, b) => b.downloads - a.downloads || b.ratingAvg - a.ratingAvg
          );

          vi.mocked(prisma.skill.findMany).mockResolvedValue(sorted as any);
          vi.mocked(prisma.skill.count).mockResolvedValue(rawResults.length);

          const response = await searchSkills("test query", 1, 20);

          for (const result of response.results) {
            expect(typeof result.name).toBe("string");
            expect(result.name.length).toBeGreaterThan(0);

            expect(typeof result.description).toBe("string");
            expect(result.description.length).toBeGreaterThan(0);

            expect(typeof result.downloads).toBe("number");
            expect(result.downloads).toBeGreaterThanOrEqual(0);

            expect(typeof result.ratingAvg).toBe("number");
            expect(result.ratingAvg).toBeGreaterThanOrEqual(0);
            expect(result.ratingAvg).toBeLessThanOrEqual(5);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
