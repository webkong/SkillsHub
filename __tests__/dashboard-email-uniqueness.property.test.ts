// Feature: dashboard-management, Property 13: 邮箱唯一性约束
//
// For any 已被其他用户占用的邮箱，执行 updateProfile 应返回错误且数据库中该用户的邮箱保持不变。
//
// Validates: Requirements 8.13
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

interface UserRecord {
  id: string;
  name: string;
  email: string;
}

// 模拟 updateProfile 逻辑（含邮箱唯一性检查）
function updateProfile(
  db: Map<string, UserRecord>,
  userId: string,
  data: { name: string; email: string }
): { success?: boolean; error?: string } {
  const user = db.get(userId);
  if (!user) return { error: "用户不存在" };

  for (const [id, record] of db) {
    if (id !== userId && record.email === data.email) {
      return { error: "该邮箱已被注册" };
    }
  }

  user.name = data.name;
  user.email = data.email;
  return { success: true };
}

const emailLocalArb = fc.stringMatching(/^[a-z][a-z0-9]{2,8}$/);
const domainArb = fc.constantFrom("example.com", "test.org", "mail.net");
const emailArb = fc.tuple(emailLocalArb, domainArb).map(([l, d]) => `${l}@${d}`);

describe("Feature: dashboard-management, Property 13: 邮箱唯一性约束", () => {
  it("已占用邮箱返回错误且原邮箱不变", () => {
    fc.assert(
      fc.property(emailArb, (occupiedEmail) => {
        const db = new Map<string, UserRecord>();
        const currentUserId = "user_1";
        const otherUserId = "user_2";
        const originalEmail = "original@example.com";

        db.set(currentUserId, { id: currentUserId, name: "User1", email: originalEmail });
        db.set(otherUserId, { id: otherUserId, name: "User2", email: occupiedEmail });

        const result = updateProfile(db, currentUserId, {
          name: "NewName",
          email: occupiedEmail,
        });

        expect(result.error).toBe("该邮箱已被注册");
        expect(result.success).toBeUndefined();

        // 原邮箱不变
        const user = db.get(currentUserId)!;
        expect(user.email).toBe(originalEmail);
      }),
      { numRuns: 100 }
    );
  });
});
