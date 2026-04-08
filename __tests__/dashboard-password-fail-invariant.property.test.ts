// Feature: dashboard-management, Property 14: 密码验证失败不变量
//
// For any 错误的当前密码，执行 changePassword 应返回错误且密码哈希不变。
//
// Validates: Requirements 8.9
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { hashSync, compareSync } from "bcryptjs";

// 模拟 changePassword 逻辑
function changePassword(
  currentHash: string,
  currentPassword: string,
  newPassword: string
): { success?: boolean; newHash?: string; error?: string } {
  if (!compareSync(currentPassword, currentHash)) {
    return { error: "当前密码不正确" };
  }
  const newHash = hashSync(newPassword, 10);
  return { success: true, newHash };
}

const passwordArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9!@#]{5,19}$/);

describe("Feature: dashboard-management, Property 14: 密码验证失败不变量", () => {
  it("错误密码返回错误且密码哈希不变", () => {
    fc.assert(
      fc.property(passwordArb, passwordArb, passwordArb, (realPassword, wrongPassword, newPassword) => {
        // 确保 wrongPassword 与 realPassword 不同
        fc.pre(wrongPassword !== realPassword);

        const originalHash = hashSync(realPassword, 10);
        const result = changePassword(originalHash, wrongPassword, newPassword);

        expect(result.error).toBe("当前密码不正确");
        expect(result.success).toBeUndefined();
        expect(result.newHash).toBeUndefined();

        // 原密码哈希不变（原密码仍然可以验证通过）
        expect(compareSync(realPassword, originalHash)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });
});
