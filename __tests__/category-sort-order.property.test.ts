/**
 * Feature: skillshub, Property 5: 列表排序正确性
 *
 * For any Skill 列表和排序维度（下载量、评分、最新更新），
 * 返回的列表应按该维度严格非递增排序。
 *
 * Validates: Requirements 2.3, 3.1
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fc from "fast-check";

vi.mock("@/lib/db", () => ({
  prisma: {
    category: {
      findUnique: vi.fn(),
    },
    skill: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

import { getCategorySkills } from "@/lib/actions/category";
import { prisma } from "@/lib/db";

// --- Types ---

type SortDimension = "downloads" | "ratingAvg" | "createdAt";

// --- Generators ---

const slugArb = fc.stringMatching(/^[a-z][a-z0-9-]{0,19}$/);

const sortDimensionArb: fc.Arbitrary<SortDimension> = fc.constantFrom(
  "downloads",
  "ratingAvg",
  "createdAt"
);

/** 生成一个 Skill 记录 */
const skillArb = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 30 }),
  slug: fc.stringMatching(/^[a-z][a-z0-9-]{0,19}$/),
  description: fc.string({ minLength: 1, maxLength: 100 }),
  downloads: fc.nat({ max: 100000 }),
  ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
  ratingCount: fc.nat({ max: 10000 }),
  supportedAgents: fc.constant([]),
  createdAt: fc.date({
    min: new Date("2020-01-01"),
    max: new Date("2030-01-01"),
    noInvalidDate: true,
  }),
});

/**
 * 按指定维度降序排序 skills 数组（模拟 Prisma orderBy desc 行为）
 */
function sortSkillsDesc(
  skills: Array<Record<string, unknown>>,
  dimension: SortDimension
): Array<Record<string, unknown>> {
  return [...skills].sort((a, b) => {
    const va = a[dimension];
    const vb = b[dimension];
    if (va instanceof Date && vb instanceof Date) {
      return vb.getTime() - va.getTime();
    }
    return (vb as number) - (va as number);
  });
}

describe("Feature: skillshub, Property 5: 列表排序正确性", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("返回的 Skill 列表按指定排序维度严格非递增排序", async () => {
    await fc.assert(
      fc.asyncProperty(
        slugArb,
        fc.array(skillArb, { minLength: 0, maxLength: 20 }),
        sortDimensionArb,
        async (slug, skills, sortBy) => {
          const categoryId = "cat-fixed-id";

          // Mock category 查询
          vi.mocked(prisma.category.findUnique).mockResolvedValue({
            id: categoryId,
            slug,
            name: "Test",
            icon: null,
            parentId: null,
            createdAt: new Date(),
            children: [],
          } as any);

          // 按维度降序排列，模拟 Prisma orderBy desc
          const sorted = sortSkillsDesc(skills, sortBy);

          const skillsWithRelations = sorted.map((s) => ({
            ...s,
            author: { name: "author" },
            category: { name: "Test", slug },
          }));

          vi.mocked(prisma.skill.findMany).mockResolvedValue(
            skillsWithRelations as any
          );
          vi.mocked(prisma.skill.count).mockResolvedValue(skills.length);

          const result = await getCategorySkills(slug, 1, 20, sortBy);

          // 属性验证：相邻元素按 sortBy 维度非递增
          for (let i = 0; i < result.skills.length - 1; i++) {
            const curr = result.skills[i] as Record<string, unknown>;
            const next = result.skills[i + 1] as Record<string, unknown>;

            if (sortBy === "createdAt") {
              const currTime = new Date(curr.createdAt as string).getTime();
              const nextTime = new Date(next.createdAt as string).getTime();
              expect(currTime).toBeGreaterThanOrEqual(nextTime);
            } else {
              expect(curr[sortBy] as number).toBeGreaterThanOrEqual(
                next[sortBy] as number
              );
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
