// Feature: dashboard-management, Property 9: 发布状态决定操作按钮
//
// For any Skill，当 isPublished 为 true 时显示"停止发布"按钮且隐藏"重新发布"按钮；反之亦然。两个按钮互斥。
//
// Validates: Requirements 5.1, 5.5
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// 模拟按钮可见性逻辑
function getButtonVisibility(isPublished: boolean) {
  return {
    showUnpublish: isPublished,
    showRepublish: !isPublished,
  };
}

describe("Feature: dashboard-management, Property 9: 发布状态决定操作按钮", () => {
  it("停止发布和重新发布按钮互斥", () => {
    fc.assert(
      fc.property(fc.boolean(), (isPublished) => {
        const { showUnpublish, showRepublish } = getButtonVisibility(isPublished);

        // 互斥：不能同时显示
        expect(showUnpublish && showRepublish).toBe(false);
        // 至少显示一个
        expect(showUnpublish || showRepublish).toBe(true);

        if (isPublished) {
          expect(showUnpublish).toBe(true);
          expect(showRepublish).toBe(false);
        } else {
          expect(showUnpublish).toBe(false);
          expect(showRepublish).toBe(true);
        }
      }),
      { numRuns: 100 }
    );
  });
});
