/**
 * Feature: skillshub, Property 1: 搜索结果按相关度排序
 *
 * For any 搜索查询和 Skill 数据集，搜索引擎返回的结果列表中，
 * 每个结果的相关度分数应大于等于其后一个结果的相关度分数。
 *
 * Validates: Requirements 1.1
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fc from "fast-check";

// 使用 vi.hoisted 确保 mock 引用在提升后仍可用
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

describe("Feature: skillshub, Property 1: 搜索结果按相关度排序", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("向量搜索路径：结果按 similarity 降序排列", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(searchResultWithSimilarityArb, { minLength: 0, maxLength: 30 }),
        async (rawResults) => {
          // 设置环境变量使 generateEmbedding 不提前返回 null
          process.env.OPENAI_API_KEY = "test-key";

          // Mock OpenAI embeddings 返回假向量
          mockEmbeddingsCreate.mockResolvedValue({
            data: [{ embedding: new Array(1536).fill(0.1) }],
          });

          // 模拟数据库按 similarity 降序返回
          const sortedByDb = [...rawResults].sort(
            (a, b) => b.similarity - a.similarity
          );

          vi.mocked(prisma.$queryRawUnsafe)
            .mockResolvedValueOnce(sortedByDb)
            .mockResolvedValueOnce([{ count: BigInt(rawResults.length) }]);

          const response = await searchSkills("test query", 1, 30);

          // 验证属性：每个结果的 similarity >= 下一个结果的 similarity
          for (let i = 0; i < response.results.length - 1; i++) {
            expect(response.results[i].similarity!).toBeGreaterThanOrEqual(
              response.results[i + 1].similarity!
            );
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("关键词搜索路径：结果按 downloads 降序排列", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(searchResultKeywordArb, { minLength: 0, maxLength: 30 }),
        async (rawResults) => {
          // 删除 API Key 使 generateEmbedding 返回 null，走关键词搜索
          delete process.env.OPENAI_API_KEY;

          // 模拟数据库按 downloads desc 排序返回
          const sortedByDb = [...rawResults].sort(
            (a, b) => b.downloads - a.downloads || b.ratingAvg - a.ratingAvg
          );

          vi.mocked(prisma.skill.findMany).mockResolvedValue(sortedByDb as any);
          vi.mocked(prisma.skill.count).mockResolvedValue(rawResults.length);

          const response = await searchSkills("test query", 1, 30);

          // 验证属性：每个结果的 downloads >= 下一个结果的 downloads
          for (let i = 0; i < response.results.length - 1; i++) {
            expect(response.results[i].downloads).toBeGreaterThanOrEqual(
              response.results[i + 1].downloads
            );
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
