// Feature: dashboard-management, Property 15: 两个保存操作互不影响
//
// 分别执行 updateProfile 和 changePassword，验证 updateProfile 不改变密码，changePassword 不改变用户名/邮箱。
//
// Validates: Requirements 8.2, 8.4, 8.7
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { hashSync, compareSync } from "bcryptjs";

interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
}

// 模拟 updateProfile
function updateProfile(user: UserRecord, data: { name: string; email: string }): UserRecord {
  return { ...user, name: data.name, email: data.email };
}

// 模拟 changePassword
function changePassword(
  user: UserRecord,
  currentPassword: string,
  newPassword: string
): { user: UserRecord; error?: string } {
  if (!compareSync(currentPassword, user.passwordHash)) {
    return { user, error: "当前密码不正确" };
  }
  const newHash = hashSync(newPassword, 10);
  return { user: { ...user, passwordHash: newHash } };
}

const nameArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9]{1,15}$/);
const emailArb = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9]{2,8}$/),
    fc.constantFrom("example.com", "test.org")
  )
  .map(([l, d]) => `${l}@${d}`);
const passwordArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9!@#]{5,19}$/);

describe("Feature: dashboard-management, Property 15: 两个保存操作互不影响", () => {
  it("updateProfile 不改变密码", () => {
    fc.assert(
      fc.property(nameArb, emailArb, passwordArb, (newName, newEmail, originalPassword) => {
        const originalHash = hashSync(originalPassword, 10);
        const user: UserRecord = {
          id: "user_1",
          name: "OldName",
          email: "old@example.com",
          passwordHash: originalHash,
        };

        const updated = updateProfile(user, { name: newName, email: newEmail });

        // 名称和邮箱已更新
        expect(updated.name).toBe(newName);
        expect(updated.email).toBe(newEmail);
        // 密码哈希不变
        expect(updated.passwordHash).toBe(originalHash);
        expect(compareSync(originalPassword, updated.passwordHash)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  it("changePassword 不改变用户名和邮箱", () => {
    fc.assert(
      fc.property(passwordArb, passwordArb, (currentPassword, newPassword) => {
        fc.pre(currentPassword !== newPassword);

        const originalHash = hashSync(currentPassword, 10);
        const user: UserRecord = {
          id: "user_1",
          name: "OriginalName",
          email: "original@example.com",
          passwordHash: originalHash,
        };

        const result = changePassword(user, currentPassword, newPassword);

        expect(result.error).toBeUndefined();
        // 用户名和邮箱不变
        expect(result.user.name).toBe("OriginalName");
        expect(result.user.email).toBe("original@example.com");
        // 密码已更新
        expect(compareSync(newPassword, result.user.passwordHash)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });
});
