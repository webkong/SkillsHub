// Feature: dashboard-management, Property 1: 角色决定菜单可见性
//
// For any UserRole（USER / DEVELOPER / ADMIN），Sidebar 渲染的菜单项集合应严格匹配该角色的权限规则。
//
// Validates: Requirements 1.3, 1.7, 2.5, 7.1, 7.3, 8.1
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { getVisibleItems } from "@/components/dashboard/sidebar";
import type { MenuItem } from "@/components/dashboard/sidebar";

// 菜单项配置（与 sidebar.tsx 一致，不需要 icon 和 label）
const menuItems: MenuItem[] = [
  { href: "/dashboard", label: "", icon: null as any },
  { href: "/dashboard/favorites", label: "", icon: null as any },
  { href: "/dashboard/subscriptions", label: "", icon: null as any },
  { href: "/dashboard/skills", label: "", icon: null as any, roles: ["DEVELOPER", "ADMIN"] },
  { href: "/dashboard/scrape", label: "", icon: null as any, roles: ["ADMIN"] },
  { href: "/dashboard/profile", label: "", icon: null as any },
];

const roleArb = fc.constantFrom("USER", "DEVELOPER", "ADMIN");

describe("Feature: dashboard-management, Property 1: 角色决定菜单可见性", () => {
  it("USER 看到 4 项，DEVELOPER 看到 5 项，ADMIN 看到 6 项", () => {
    fc.assert(
      fc.property(roleArb, (role) => {
        const visible = getVisibleItems(menuItems, role);
        const visibleHrefs = visible.map((item) => item.href);

        if (role === "USER") {
          expect(visible).toHaveLength(4);
          expect(visibleHrefs).toContain("/dashboard");
          expect(visibleHrefs).toContain("/dashboard/favorites");
          expect(visibleHrefs).toContain("/dashboard/subscriptions");
          expect(visibleHrefs).toContain("/dashboard/profile");
          expect(visibleHrefs).not.toContain("/dashboard/skills");
          expect(visibleHrefs).not.toContain("/dashboard/scrape");
        } else if (role === "DEVELOPER") {
          expect(visible).toHaveLength(5);
          expect(visibleHrefs).toContain("/dashboard");
          expect(visibleHrefs).toContain("/dashboard/favorites");
          expect(visibleHrefs).toContain("/dashboard/subscriptions");
          expect(visibleHrefs).toContain("/dashboard/skills");
          expect(visibleHrefs).toContain("/dashboard/profile");
          expect(visibleHrefs).not.toContain("/dashboard/scrape");
        } else if (role === "ADMIN") {
          expect(visible).toHaveLength(6);
          expect(visibleHrefs).toContain("/dashboard");
          expect(visibleHrefs).toContain("/dashboard/favorites");
          expect(visibleHrefs).toContain("/dashboard/subscriptions");
          expect(visibleHrefs).toContain("/dashboard/skills");
          expect(visibleHrefs).toContain("/dashboard/scrape");
          expect(visibleHrefs).toContain("/dashboard/profile");
        }
      }),
      { numRuns: 100 }
    );
  });
});
