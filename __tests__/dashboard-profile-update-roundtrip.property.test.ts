// Feature: dashboard-management, Property 11: 基本信息更新 Round-Trip
//
// For any 合法的用户名和未被占用的邮箱，执行 updateProfile 后再查询数据库，返回的 name 和 email 应与提交的值一致。
//
// Validates: Requirements 8.3, 8.4, 8.5, 8.11
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// 模拟数据库
interface UserRecord {
  id: string;
  name: string;
  email: string;
  password: string;
}

// 模拟 updateProfile 逻辑
function updateProfile(
  db: Map<string, UserRecord>,
  userId: string,
  data: { name: string; email: string }
): { success?: boolean; error?: string } {
  const user = db.get(userId);
  if (!user) return { error: "用户不存在" };

  // 检查邮箱唯一性（排除自身）
  for (const [id, record] of db) {
    if (id !== userId && record.email === data.email) {
      return { error: "该邮箱已被注册" };
    }
  }

  user.name = data.name;
  user.email = data.email;
  return { success: true };
}

const nameArb = fc.stringMatching(/^[a-zA-Z\u4e00-\u9fa5][a-zA-Z0-9\u4e00-\u9fa5]{1,15}$/);
const emailArb = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9]{2,8}$/),
    fc.constantFrom("example.com", "test.org", "mail.net")
  )
  .map(([local, domain]) => `${local}@${domain}`);

describe("Feature: dashboard-management, Property 11: 基本信息更新 Round-Trip", () => {
  it("更新后数据库值与提交值一致", () => {
    fc.assert(
      fc.property(nameArb, emailArb, (newName, newEmail) => {
        const db = new Map<string, UserRecord>();
        const userId = "user_1";
        db.set(userId, {
          id: userId,
          name: "OldName",
          email: "old@example.com",
          password: "hashed_pw",
        });

        const result = updateProfile(db, userId, { name: newName, email: newEmail });
        expect(result.success).toBe(true);

        const updated = db.get(userId)!;
        expect(updated.name).toBe(newName);
        expect(updated.email).toBe(newEmail);
        // 密码不应被改变
        expect(updated.password).toBe("hashed_pw");
      }),
      { numRuns: 100 }
    );
  });
});
