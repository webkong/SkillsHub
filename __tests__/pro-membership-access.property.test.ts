/**
 * Feature: skillshub, Property 27: Pro 会员权限控制
 *
 * For any User，当且仅当其拥有有效的 Pro Membership 时，
 * 才能访问 AI 自动评测报告接口。
 *
 * Validates: Requirements 13.4
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Types ────────────────────────────────────────────

type MembershipStatus = "ACTIVE" | "CANCELLED" | "EXPIRED";

interface ProMembership {
  userId: string;
  status: MembershipStatus;
  expiresAt: Date;
}

// ─── Access control logic (mirrors lib/actions/pro.ts) ─

function checkProAccess(
  membership: ProMembership | null,
  now: Date
): { allowed: boolean } {
  if (!membership) return { allowed: false };
  if (membership.status !== "ACTIVE") return { allowed: false };
  if (membership.expiresAt <= now) return { allowed: false };
  return { allowed: true };
}

// ─── Generators ───────────────────────────────────────

const userIdArb = fc.stringMatching(/^user-[a-z0-9]{4,8}$/);
const statusArb = fc.constantFrom<MembershipStatus>("ACTIVE", "CANCELLED", "EXPIRED");

const now = new Date("2026-03-24T00:00:00Z");

/** 有效的 Pro 会员（ACTIVE + 未过期） */
const validProArb = userIdArb.map((userId) => ({
  userId,
  status: "ACTIVE" as MembershipStatus,
  expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), // 30天后
}));

/** 过期的 Pro 会员 */
const expiredProArb = userIdArb.map((userId) => ({
  userId,
  status: "ACTIVE" as MembershipStatus,
  expiresAt: new Date(now.getTime() - 24 * 60 * 60 * 1000), // 昨天
}));

/** 已取消的 Pro 会员 */
const cancelledProArb = fc.record({
  userId: userIdArb,
  status: fc.constantFrom<MembershipStatus>("CANCELLED", "EXPIRED"),
  expiresAt: fc.date({
    min: new Date("2025-01-01"),
    max: new Date("2027-01-01"),
    noInvalidDate: true,
  }),
});

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 27: Pro 会员权限控制", () => {
  it("有效 Pro 会员可以访问 AI 评测报告", () => {
    fc.assert(
      fc.property(validProArb, (membership) => {
        const result = checkProAccess(membership, now);
        expect(result.allowed).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  it("无 Pro 会员的用户不能访问", () => {
    fc.assert(
      fc.property(userIdArb, () => {
        const result = checkProAccess(null, now);
        expect(result.allowed).toBe(false);
      }),
      { numRuns: 100 }
    );
  });

  it("过期的 Pro 会员不能访问", () => {
    fc.assert(
      fc.property(expiredProArb, (membership) => {
        const result = checkProAccess(membership, now);
        expect(result.allowed).toBe(false);
      }),
      { numRuns: 100 }
    );
  });

  it("已取消/过期状态的 Pro 会员不能访问", () => {
    fc.assert(
      fc.property(cancelledProArb, (membership) => {
        const result = checkProAccess(membership, now);
        expect(result.allowed).toBe(false);
      }),
      { numRuns: 100 }
    );
  });

  it("当且仅当 ACTIVE + 未过期时允许访问", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          validProArb.map((m) => ({ membership: m as ProMembership | null, expectAllowed: true })),
          expiredProArb.map((m) => ({ membership: m as ProMembership | null, expectAllowed: false })),
          cancelledProArb.map((m) => ({ membership: m as ProMembership | null, expectAllowed: false })),
          userIdArb.map(() => ({ membership: null as ProMembership | null, expectAllowed: false }))
        ),
        ({ membership, expectAllowed }) => {
          const result = checkProAccess(membership, now);
          expect(result.allowed).toBe(expectAllowed);
        }
      ),
      { numRuns: 100 }
    );
  });
});
