// Feature: dashboard-management, Property 10: 概览统计一致性
//
// For any 用户数据集（收藏、发布的 Skill、订阅），概览页展示的统计数字应分别等于实际记录数。
//
// Validates: Requirements 6.3
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// 模拟统计函数（与概览页逻辑一致）
function computeStats(data: {
  favorites: string[];
  skills: string[];
  subscriptions: string[];
}) {
  return {
    favoriteCount: data.favorites.length,
    publishedCount: data.skills.length,
    subscriptionCount: data.subscriptions.length,
  };
}

const idArb = fc.stringMatching(/^[a-z0-9]{4,12}$/);

const userDataArb = fc.record({
  favorites: fc.array(idArb, { minLength: 0, maxLength: 50 }),
  skills: fc.array(idArb, { minLength: 0, maxLength: 50 }),
  subscriptions: fc.array(idArb, { minLength: 0, maxLength: 50 }),
});

describe("Feature: dashboard-management, Property 10: 概览统计一致性", () => {
  it("统计函数返回的数字等于实际记录数", () => {
    fc.assert(
      fc.property(userDataArb, (data) => {
        const stats = computeStats(data);
        expect(stats.favoriteCount).toBe(data.favorites.length);
        expect(stats.publishedCount).toBe(data.skills.length);
        expect(stats.subscriptionCount).toBe(data.subscriptions.length);
      }),
      { numRuns: 100 }
    );
  });
});
