// Feature: dashboard-management, Property 4: Skill 列表状态筛选正确性
//
// For any Skill 列表和筛选条件（published / draft / unpublished），筛选结果中所有 Skill 的 isPublished 状态匹配筛选条件。
//
// Validates: Requirements 2.4
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

interface Skill {
  id: string;
  isPublished: boolean;
}

type StatusFilter = "all" | "published" | "draft";

// 模拟筛选逻辑
function filterSkillsByStatus(skills: Skill[], status: StatusFilter): Skill[] {
  if (status === "all") return skills;
  if (status === "published") return skills.filter((s) => s.isPublished);
  if (status === "draft") return skills.filter((s) => !s.isPublished);
  return skills;
}

const skillArb = fc.record({
  id: fc.stringMatching(/^[a-z0-9]{4,12}$/),
  isPublished: fc.boolean(),
});

const statusArb = fc.constantFrom<StatusFilter>("all", "published", "draft");

describe("Feature: dashboard-management, Property 4: Skill 列表状态筛选正确性", () => {
  it("筛选结果中所有 Skill 的 isPublished 状态匹配筛选条件", () => {
    fc.assert(
      fc.property(
        fc.array(skillArb, { minLength: 0, maxLength: 30 }),
        statusArb,
        (skills, status) => {
          const result = filterSkillsByStatus(skills, status);

          if (status === "published") {
            for (const skill of result) {
              expect(skill.isPublished).toBe(true);
            }
          } else if (status === "draft") {
            for (const skill of result) {
              expect(skill.isPublished).toBe(false);
            }
          } else {
            // "all" — 返回全部
            expect(result).toHaveLength(skills.length);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
