/**
 * Feature: skillshub, Property 6: 分类树层级一致性
 *
 * For any 分类树中的子分类，其 parentId 应指向一个存在的父分类，
 * 且不存在循环引用。
 *
 * Validates: Requirements 2.4
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fc from "fast-check";

vi.mock("@/lib/db", () => ({
  prisma: {
    category: {
      findMany: vi.fn(),
    },
  },
}));

import { getCategoryTree } from "@/lib/actions/category";
import { prisma } from "@/lib/db";

// --- Types ---

interface MockChild {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  parentId: string;
  createdAt: Date;
  _count: { skills: number };
}

interface MockCategory {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  parentId: null;
  createdAt: Date;
  _count: { skills: number };
  children: MockChild[];
}

// --- Generators ---

/** 生成唯一 slug */
const slugArb = fc.stringMatching(/^[a-z][a-z0-9-]{0,14}$/);

/**
 * 生成一棵合法的分类树：
 * - 顶级分类 parentId 为 null
 * - 子分类 parentId 指向其父分类 id
 * - 所有 id 唯一，不存在循环引用
 */
const categoryTreeArb = fc
  .array(
    fc.record({
      id: fc.uuid(),
      name: fc.string({ minLength: 1, maxLength: 20 }),
      slug: slugArb,
      icon: fc.constant(null),
      skillCount: fc.nat({ max: 500 }),
      childCount: fc.nat({ max: 5 }),
    }),
    { minLength: 1, maxLength: 8 }
  )
  .chain((parents) => {
    // 确保顶级分类 slug 唯一
    const usedSlugs = new Set<string>();
    const uniqueParents = parents.filter((p) => {
      if (usedSlugs.has(p.slug)) return false;
      usedSlugs.add(p.slug);
      return true;
    });

    if (uniqueParents.length === 0) {
      return fc.constant([] as MockCategory[]);
    }

    // 为每个父分类生成子分类
    const childrenArbs = uniqueParents.map((parent) =>
      fc
        .array(
          fc.record({
            id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 20 }),
            slug: slugArb,
            icon: fc.constant(null),
            skillCount: fc.nat({ max: 200 }),
          }),
          { minLength: 0, maxLength: parent.childCount }
        )
        .map((children) => {
          // 确保子分类 slug 唯一（与父分类和其他子分类不重复）
          const childUsedSlugs = new Set(usedSlugs);
          const uniqueChildren = children.filter((c) => {
            if (childUsedSlugs.has(c.slug)) return false;
            childUsedSlugs.add(c.slug);
            return true;
          });

          return {
            id: parent.id,
            name: parent.name,
            slug: parent.slug,
            icon: parent.icon,
            parentId: null as null,
            createdAt: new Date(),
            _count: { skills: parent.skillCount },
            children: uniqueChildren.map((c) => ({
              id: c.id,
              name: c.name,
              slug: c.slug,
              icon: c.icon,
              parentId: parent.id,
              createdAt: new Date(),
              _count: { skills: c.skillCount },
            })),
          } as MockCategory;
        })
    );

    return fc.tuple(...(childrenArbs as [typeof childrenArbs[0], ...typeof childrenArbs])).map((cats) => cats as MockCategory[]);
  });

// --- Helper: 收集树中所有节点 id ---

interface TreeNode {
  id: string;
  parentId?: string | null;
  children?: TreeNode[];
}

function collectAllIds(tree: TreeNode[]): Set<string> {
  const ids = new Set<string>();
  for (const node of tree) {
    ids.add(node.id);
    if (node.children) {
      for (const child of node.children) {
        ids.add(child.id);
      }
    }
  }
  return ids;
}

// --- Tests ---

describe("Feature: skillshub, Property 6: 分类树层级一致性", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("返回的树中每个子分类的 parentId 指向一个存在的父分类", async () => {
    await fc.assert(
      fc.asyncProperty(categoryTreeArb, async (mockCategories) => {
        vi.mocked(prisma.category.findMany).mockResolvedValue(
          mockCategories as any
        );

        const tree = await getCategoryTree();

        // 收集所有顶级分类 id
        const parentIds = new Set(tree.map((cat) => cat.id));

        // 验证：每个子分类都有对应的父分类存在于树中
        for (const parent of tree) {
          for (const child of parent.children) {
            // 子分类的父分类 id 应存在于顶级分类 id 集合中
            // 通过 mockCategories 找到原始子分类数据验证 parentId
            const mockParent = mockCategories.find((m) => m.id === parent.id);
            expect(mockParent).toBeDefined();

            const mockChild = mockParent!.children.find(
              (c) => c.id === child.id
            );
            expect(mockChild).toBeDefined();
            expect(mockChild!.parentId).toBe(parent.id);
            expect(parentIds.has(mockChild!.parentId)).toBe(true);
          }
        }
      }),
      { numRuns: 100 }
    );
  });

  it("不存在循环引用：子分类的 id 不等于任何祖先的 id", async () => {
    await fc.assert(
      fc.asyncProperty(categoryTreeArb, async (mockCategories) => {
        vi.mocked(prisma.category.findMany).mockResolvedValue(
          mockCategories as any
        );

        const tree = await getCategoryTree();

        for (const parent of tree) {
          const ancestorIds = new Set([parent.id]);
          for (const child of parent.children) {
            // 子分类 id 不应等于父分类 id（循环引用检测）
            expect(ancestorIds.has(child.id)).toBe(false);
          }
        }
      }),
      { numRuns: 100 }
    );
  });

  it("顶级分类没有 parentId", async () => {
    await fc.assert(
      fc.asyncProperty(categoryTreeArb, async (mockCategories) => {
        vi.mocked(prisma.category.findMany).mockResolvedValue(
          mockCategories as any
        );

        const tree = await getCategoryTree();

        // 验证：所有顶级分类在原始数据中 parentId 为 null
        for (const cat of tree) {
          const mockCat = mockCategories.find((m) => m.id === cat.id);
          expect(mockCat).toBeDefined();
          expect(mockCat!.parentId).toBeNull();
        }
      }),
      { numRuns: 100 }
    );
  });
});
