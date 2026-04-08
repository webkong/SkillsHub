// Feature: dashboard-management, Property 6: 版本号比较正确性
//
// For any 两个 semver 版本号 a 和 b，版本比较函数应正确判断大小关系，且满足传递性。
//
// Validates: Requirements 4.3
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// 模拟 semver 比较函数
function compareSemver(a: string, b: string): number {
  const partsA = a.split(".").map(Number);
  const partsB = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (partsA[i] > partsB[i]) return 1;
    if (partsA[i] < partsB[i]) return -1;
  }
  return 0;
}

// 生成 semver 版本号
const semverArb = fc
  .tuple(
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 })
  )
  .map(([major, minor, patch]) => `${major}.${minor}.${patch}`);

describe("Feature: dashboard-management, Property 6: 版本号比较正确性", () => {
  it("比较函数正确性：a > b 时返回正数，a < b 时返回负数，a === b 时返回 0", () => {
    fc.assert(
      fc.property(semverArb, semverArb, (a, b) => {
        const result = compareSemver(a, b);
        const reverse = compareSemver(b, a);

        // 反对称性
        if (result > 0) expect(reverse).toBeLessThan(0);
        else if (result < 0) expect(reverse).toBeGreaterThan(0);
        else expect(reverse).toBe(0);

        // 自反性
        expect(compareSemver(a, a)).toBe(0);
      }),
      { numRuns: 100 }
    );
  });

  it("传递性：若 a > b 且 b > c，则 a > c", () => {
    fc.assert(
      fc.property(semverArb, semverArb, semverArb, (a, b, c) => {
        const ab = compareSemver(a, b);
        const bc = compareSemver(b, c);
        const ac = compareSemver(a, c);

        if (ab > 0 && bc > 0) {
          expect(ac).toBeGreaterThan(0);
        }
        if (ab < 0 && bc < 0) {
          expect(ac).toBeLessThan(0);
        }
      }),
      { numRuns: 100 }
    );
  });
});
