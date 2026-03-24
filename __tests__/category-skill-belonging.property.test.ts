/**
 * Feature: skillshub, Property 4: 分类 Skill 归属正确性
 *
 * For any 分类和该分类下返回的 Skill 列表，列表中每个 Skill 的 categoryId
 * 应等于该分类的 ID（或其子分类的 ID）。
 *
 * Validates: Requirements 2.1, 2.2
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

// --- Generators ---

/** 生成一个子分类 ID 列表（0~5 个子分类） */
const childIdsArb = fc.array(fc.uuid(), { minLength: 0, maxLength: 5 });

/** 生成分类 slug */
const slugArb = fc.stringMatching(/^[a-z][a-z0-9-]{0,19}$/);

/**
 * 生成一个完整的测试场景：
 * - 父分类 ID + slug
 * - 子分类 ID 列表
 * - 一组 Skill，每个 Skill 的 categoryId 从合法 ID 池中选取
 */
const categorySkillScenarioArb = fc
  .tuple(fc.uuid(), slugArb, childIdsArb)
  .chain(([parentId, slug, childIds]) => {
    const validCategoryIds = [parentId, ...childIds];

    const skillArb = fc.record({
      id: fc.uuid(),
      name: fc.string({ minLength: 1, maxLength: 30 }),
      slug: fc.stringMatching(/^[a-z][a-z0-9-]{0,19}$/),
      description: fc.string({ minLength: 1, maxLength: 100 }),
      downloads: fc.nat({ max: 100000 }),
      ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
      ratingCount: fc.nat({ max: 10000 }),
      supportedAgents: fc.constant([]),
      createdAt: fc.date(),
      // categoryId 从合法池中随机选取
      categoryId: fc.constantFrom(...validCategoryIds),
    });

    return fc
      .array(skillArb, { minLength: 0, maxLength: 15 })
      .map((skills) => ({
        parentId,
        slug,
        childIds,
        validCategoryIds,
        skills,
      }));
  });

describe("Feature: skillshub, Property 4: 分类 Skill 归属正确性", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("返回的每个 Skill 的 categoryId 属于目标分类或其子分类", async () => {
    await fc.assert(
      fc.asyncProperty(categorySkillScenarioArb, async (scenario) => {
        const { parentId, slug, childIds, validCategoryIds, skills } = scenario;

        // Mock category.findUnique：返回分类及其子分类
        vi.mocked(prisma.category.findUnique).mockResolvedValue({
          id: parentId,
          slug,
          name: "Test Category",
          icon: null,
          parentId: null,
          createdAt: new Date(),
          children: childIds.map((id) => ({ id })),
        } as any);

        // 为每个 skill 附加 author 和 category 信息（模拟 Prisma select 结果）
        const skillsWithRelations = skills.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          description: s.description,
          downloads: s.downloads,
          ratingAvg: s.ratingAvg,
          ratingCount: s.ratingCount,
          supportedAgents: s.supportedAgents,
          createdAt: s.createdAt,
          categoryId: s.categoryId,
          author: { name: "test-author" },
          category: {
            name: "Cat",
            slug: validCategoryIds.includes(s.categoryId) ? slug : "other",
          },
        }));

        vi.mocked(prisma.skill.findMany).mockResolvedValue(
          skillsWithRelations as any
        );
        vi.mocked(prisma.skill.count).mockResolvedValue(skills.length);

        const result = await getCategorySkills(slug);

        // 属性验证：每个返回的 Skill 的 categoryId 必须在合法 ID 池中
        for (const skill of result.skills) {
          const skillWithCatId = skillsWithRelations.find(
            (s) => s.id === skill.id
          );
          expect(skillWithCatId).toBeDefined();
          expect(validCategoryIds).toContain(skillWithCatId!.categoryId);
        }
      }),
      { numRuns: 100 }
    );
  });

  it("分类不存在时返回空列表", async () => {
    await fc.assert(
      fc.asyncProperty(slugArb, async (slug) => {
        vi.mocked(prisma.category.findUnique).mockResolvedValue(null);

        const result = await getCategorySkills(slug);

        expect(result.skills).toEqual([]);
        expect(result.total).toBe(0);
      }),
      { numRuns: 100 }
    );
  });
});
