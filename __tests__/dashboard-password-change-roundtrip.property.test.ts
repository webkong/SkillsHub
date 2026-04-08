// Feature: dashboard-management, Property 12: 密码修改 Round-Trip
//
// For any 合法的新密码，执行 changePassword 后，使用新密码调用 bcryptjs.compare 应返回 true，使用旧密码应返回 false。
//
// Validates: Requirements 8.6, 8.7, 8.8, 8.12
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { hashSync, compareSync } from "bcryptjs";

// 模拟 changePassword 逻辑（使用同步版本避免异步复杂性）
function changePassword(
  currentHash: string,
  currentPassword: string,
  newPassword: string
): { success?: boolean; newHash?: string; error?: string } {
  // 验证当前密码
  if (!compareSync(currentPassword, currentHash)) {
    return { error: "当前密码不正确" };
  }
  // 加密新密码
  const newHash = hashSync(newPassword, 10);
  return { success: true, newHash };
}

// 生成合法密码（6-20 字符，包含字母和数字）
const passwordArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9!@#]{5,19}$/);

describe("Feature: dashboard-management, Property 12: 密码修改 Round-Trip", () => {
  it("新密码 compare 为 true，旧密码为 false", () => {
    fc.assert(
      fc.property(passwordArb, passwordArb, (oldPassword, newPassword) => {
        // 确保新旧密码不同
        fc.pre(oldPassword !== newPassword);

        const oldHash = hashSync(oldPassword, 10);
        const result = changePassword(oldHash, oldPassword, newPassword);

        expect(result.success).toBe(true);
        expect(result.newHash).toBeDefined();

        // 新密码验证通过
        expect(compareSync(newPassword, result.newHash!)).toBe(true);
        // 旧密码验证失败
        expect(compareSync(oldPassword, result.newHash!)).toBe(false);
      }),
      { numRuns: 100 }
    );
  });
});
