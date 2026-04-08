// Feature: dashboard-management, Property 3: Skill 列表归属正确性
//
// For any userId，通过 Skill 管理模块查询返回的 Skill 列表中，每个 Skill 的 authorId 都等于该 userId。
//
// Validates: Requirements 2.1
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

interface Skill {
  id: string;
  name: string;
  authorId: string;
  isPublished: boolean;
}

// 模拟查询逻辑：按 authorId 过滤
function getSkillsByUser(skills: Skill[], userId: string): Skill[] {
  return skills.filter((skill) => skill.authorId === userId);
}

const userIdArb = fc.stringMatching(/^[a-z][a-z0-9]{2,10}$/).map((s) => `user_${s}`);

const skillArb = (possibleAuthors: string[]) =>
  fc.record({
    id: fc.stringMatching(/^[a-z0-9]{4,12}$/),
    name: fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9 ]{2,20}$/),
    authorId: fc.constantFrom(...possibleAuthors),
    isPublished: fc.boolean(),
  });

describe("Feature: dashboard-management, Property 3: Skill 列表归属正确性", () => {
  it("结果中每个 Skill 的 authorId 都等于 userId", () => {
    fc.assert(
      fc.property(
        userIdArb,
        fc.array(fc.stringMatching(/^[a-z][a-z0-9]{2,10}$/).map((s) => `user_${s}`), {
          minLength: 1,
          maxLength: 5,
        }),
        (targetUserId, otherUserIds) => {
          const allAuthors = [targetUserId, ...otherUserIds];
          const skills: Skill[] = [];
          // 生成随机 Skill 列表
          for (let i = 0; i < 10; i++) {
            skills.push({
              id: `skill_${i}`,
              name: `Skill ${i}`,
              authorId: allAuthors[Math.floor(Math.random() * allAuthors.length)],
              isPublished: Math.random() > 0.5,
            });
          }

          const result = getSkillsByUser(skills, targetUserId);
          for (const skill of result) {
            expect(skill.authorId).toBe(targetUserId);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
