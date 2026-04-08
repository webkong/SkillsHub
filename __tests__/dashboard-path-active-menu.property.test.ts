// Feature: dashboard-management, Property 2: 路径决定高亮菜单项
//
// For any 有效的 Dashboard 子路径，Sidebar 中有且仅有一个菜单项被标记为激活状态。
//
// Validates: Requirements 1.5
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { isActive } from "@/components/dashboard/sidebar";

// 所有有效的 Dashboard 子路径
const validPaths = [
  "/dashboard",
  "/dashboard/favorites",
  "/dashboard/subscriptions",
  "/dashboard/skills",
  "/dashboard/skills/new",
  "/dashboard/skills/new/editor",
  "/dashboard/skills/some-id",
  "/dashboard/scrape",
  "/dashboard/profile",
];

// 所有菜单项 href
const menuHrefs = [
  "/dashboard",
  "/dashboard/favorites",
  "/dashboard/subscriptions",
  "/dashboard/skills",
  "/dashboard/scrape",
  "/dashboard/profile",
];

const pathArb = fc.constantFrom(...validPaths);

describe("Feature: dashboard-management, Property 2: 路径决定高亮菜单项", () => {
  it("对每个有效路径，有且仅有一个菜单项的 isActive 返回 true", () => {
    fc.assert(
      fc.property(pathArb, (pathname) => {
        const activeItems = menuHrefs.filter((href) => isActive(pathname, href));
        expect(activeItems).toHaveLength(1);
      }),
      { numRuns: 100 }
    );
  });
});
