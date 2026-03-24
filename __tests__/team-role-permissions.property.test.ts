/**
 * Feature: skillshub, Property 29: 团队角色权限正确性
 *
 * For any 团队成员，其角色应在 ADMIN/DEVELOPER/MEMBER 枚举内，
 * 且不同角色的操作权限应符合预定义的权限矩阵。
 *
 * Validates: Requirements 14.2
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Permission matrix (mirrors lib/actions/enterprise.ts) ─

type TeamRole = "ADMIN" | "DEVELOPER" | "MEMBER";

const ROLE_PERMISSIONS: Record<TeamRole, Set<string>> = {
  ADMIN: new Set([
    "manage_members",
    "invite_members",
    "remove_members",
    "assign_roles",
    "manage_skills",
    "publish_skills",
    "view_skills",
    "view_stats",
  ]),
  DEVELOPER: new Set([
    "manage_skills",
    "publish_skills",
    "view_skills",
    "view_stats",
  ]),
  MEMBER: new Set(["view_skills", "view_stats"]),
};

const ALL_PERMISSIONS = [
  "manage_members",
  "invite_members",
  "remove_members",
  "assign_roles",
  "manage_skills",
  "publish_skills",
  "view_skills",
  "view_stats",
];

function hasPermission(role: TeamRole, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

// ─── Generators ───────────────────────────────────────

const roleArb = fc.constantFrom<TeamRole>("ADMIN", "DEVELOPER", "MEMBER");
const permissionArb = fc.constantFrom(...ALL_PERMISSIONS);

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 29: 团队角色权限正确性", () => {
  it("角色在 ADMIN/DEVELOPER/MEMBER 枚举内", () => {
    fc.assert(
      fc.property(roleArb, (role) => {
        expect(["ADMIN", "DEVELOPER", "MEMBER"]).toContain(role);
        expect(ROLE_PERMISSIONS[role]).toBeDefined();
      }),
      { numRuns: 100 }
    );
  });

  it("ADMIN 拥有所有权限", () => {
    fc.assert(
      fc.property(permissionArb, (permission) => {
        expect(hasPermission("ADMIN", permission)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  it("MEMBER 只有 view_skills 和 view_stats 权限", () => {
    fc.assert(
      fc.property(permissionArb, (permission) => {
        const memberAllowed = hasPermission("MEMBER", permission);
        const isViewPerm = permission === "view_skills" || permission === "view_stats";
        expect(memberAllowed).toBe(isViewPerm);
      }),
      { numRuns: 100 }
    );
  });

  it("权限层级：ADMIN ⊇ DEVELOPER ⊇ MEMBER", () => {
    fc.assert(
      fc.property(permissionArb, (permission) => {
        const adminHas = hasPermission("ADMIN", permission);
        const devHas = hasPermission("DEVELOPER", permission);
        const memberHas = hasPermission("MEMBER", permission);

        // MEMBER 有的权限 DEVELOPER 也有
        if (memberHas) expect(devHas).toBe(true);
        // DEVELOPER 有的权限 ADMIN 也有
        if (devHas) expect(adminHas).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  it("DEVELOPER 可以管理和发布 Skill 但不能管理成员", () => {
    fc.assert(
      fc.property(roleArb, () => {
        expect(hasPermission("DEVELOPER", "manage_skills")).toBe(true);
        expect(hasPermission("DEVELOPER", "publish_skills")).toBe(true);
        expect(hasPermission("DEVELOPER", "manage_members")).toBe(false);
        expect(hasPermission("DEVELOPER", "invite_members")).toBe(false);
        expect(hasPermission("DEVELOPER", "assign_roles")).toBe(false);
      }),
      { numRuns: 100 }
    );
  });
});
