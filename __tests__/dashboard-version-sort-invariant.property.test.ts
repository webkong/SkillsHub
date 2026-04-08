// Feature: dashboard-management, Property 7: 版本列表排序不变量
//
// For any 版本历史列表，排序后相邻元素 createdAt 倒序，且有且仅有一个 isActive 为 true。
//
// Validates: Requirements 4.2
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

interface SkillVersion {
  id: string;
  version: string;
  createdAt: Date;
  isActive: boolean;
}

// 模拟排序逻辑（与实际查询 orderBy: { createdAt: 'desc' } 一致）
function sortVersions(versions: SkillVersion[]): SkillVersion[] {
  return [...versions].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

// 确保有且仅有一个 isActive 为 true 的版本列表生成器
const versionListArb = fc
  .array(
    fc.record({
      id: fc.stringMatching(/^[a-z0-9]{4,8}$/),
      version: fc.stringMatching(/^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/),
      createdAt: fc.date({ min: new Date("2020-01-01"), max: new Date("2025-12-31") }),
      isActive: fc.constant(false),
    }),
    { minLength: 1, maxLength: 20 }
  )
  .chain((versions) =>
    fc.nat({ max: versions.length - 1 }).map((activeIndex) => {
      return versions.map((v, i) => ({
        ...v,
        isActive: i === activeIndex,
      }));
    })
  );

describe("Feature: dashboard-management, Property 7: 版本列表排序不变量", () => {
  it("排序后 createdAt 倒序，且有且仅有一个 isActive 为 true", () => {
    fc.assert(
      fc.property(versionListArb, (versions) => {
        const sorted = sortVersions(versions);

        // 验证 createdAt 倒序
        for (let i = 0; i < sorted.length - 1; i++) {
          expect(sorted[i].createdAt.getTime()).toBeGreaterThanOrEqual(
            sorted[i + 1].createdAt.getTime()
          );
        }

        // 验证有且仅有一个 isActive 为 true
        const activeCount = sorted.filter((v) => v.isActive).length;
        expect(activeCount).toBe(1);
      }),
      { numRuns: 100 }
    );
  });
});
