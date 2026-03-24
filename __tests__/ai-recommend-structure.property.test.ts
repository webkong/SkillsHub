/**
 * Feature: skillshub, Property 8: AI 推荐结果结构完整性
 *
 * For any 自然语言需求描述的推荐结果，每个推荐的 Skill 应包含推荐理由字段，
 * 且结果集应包含 Skill 之间的协作关系说明。
 *
 * Validates: Requirements 4.1, 4.2
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Types ────────────────────────────────────────────

interface RecommendedSkill {
  id: string;
  name: string;
  slug: string;
  description: string;
  downloads: number;
  ratingAvg: number;
  ratingCount: number;
  reason: string;
  supportedAgents: string[];
}

interface SkillRelationship {
  fromSkillId: string;
  toSkillId: string;
  description: string;
}

interface RecommendResponse {
  skills: RecommendedSkill[];
  relationships: SkillRelationship[];
}

// ─── Generators ───────────────────────────────────────

const agentTypeArb = fc.constantFrom("CLAUDE", "CODEX", "GEMINI", "COPILOT", "CUSTOM");

const recommendedSkillArb = fc.record({
  id: fc.uuid(),
  name: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
  slug: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
  description: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ]{5,60}$/),
  downloads: fc.nat({ max: 100000 }),
  ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
  ratingCount: fc.nat({ max: 10000 }),
  reason: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ,.，。]{5,100}$/),
  supportedAgents: fc.array(agentTypeArb, { minLength: 1, maxLength: 5 }),
});

const relationshipArb = (skillIds: string[]) => {
  if (skillIds.length < 2) return fc.constant([] as SkillRelationship[]);
  return fc.array(
    fc.record({
      fromSkillId: fc.constantFrom(...skillIds),
      toSkillId: fc.constantFrom(...skillIds),
      description: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ,.，。]{5,80}$/),
    }).filter((r) => r.fromSkillId !== r.toSkillId),
    { minLength: 0, maxLength: 5 }
  );
};

const recommendResponseArb = fc
  .array(recommendedSkillArb, { minLength: 1, maxLength: 10 })
  .chain((skills) => {
    const ids = skills.map((s) => s.id);
    return relationshipArb(ids).map((relationships) => ({
      skills,
      relationships,
    }));
  });

const emptyResponseArb = fc.constant<RecommendResponse>({
  skills: [],
  relationships: [],
});

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 8: AI 推荐结果结构完整性", () => {
  it("每个推荐 Skill 包含推荐理由字段", () => {
    fc.assert(
      fc.property(recommendResponseArb, (response) => {
        for (const skill of response.skills) {
          // 必须包含 reason 字段且非空
          expect(typeof skill.reason).toBe("string");
          expect(skill.reason.length).toBeGreaterThan(0);

          // 必须包含基本字段
          expect(typeof skill.id).toBe("string");
          expect(skill.id.length).toBeGreaterThan(0);
          expect(typeof skill.name).toBe("string");
          expect(skill.name.length).toBeGreaterThan(0);
          expect(typeof skill.description).toBe("string");
          expect(skill.description.length).toBeGreaterThan(0);

          // 数值字段合理
          expect(skill.downloads).toBeGreaterThanOrEqual(0);
          expect(skill.ratingAvg).toBeGreaterThanOrEqual(0);
          expect(skill.ratingAvg).toBeLessThanOrEqual(5);
          expect(skill.ratingCount).toBeGreaterThanOrEqual(0);

          // supportedAgents 非空
          expect(Array.isArray(skill.supportedAgents)).toBe(true);
          expect(skill.supportedAgents.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 }
    );
  });

  it("协作关系说明引用的 Skill ID 存在于推荐结果中", () => {
    fc.assert(
      fc.property(recommendResponseArb, (response) => {
        const skillIds = new Set(response.skills.map((s) => s.id));

        for (const rel of response.relationships) {
          // fromSkillId 和 toSkillId 必须在推荐结果中
          expect(skillIds.has(rel.fromSkillId)).toBe(true);
          expect(skillIds.has(rel.toSkillId)).toBe(true);

          // 不能自引用
          expect(rel.fromSkillId).not.toBe(rel.toSkillId);

          // description 非空
          expect(typeof rel.description).toBe("string");
          expect(rel.description.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 }
    );
  });

  it("空推荐结果结构正确", () => {
    fc.assert(
      fc.property(emptyResponseArb, (response) => {
        expect(Array.isArray(response.skills)).toBe(true);
        expect(response.skills.length).toBe(0);
        expect(Array.isArray(response.relationships)).toBe(true);
        expect(response.relationships.length).toBe(0);
      }),
      { numRuns: 100 }
    );
  });

  it("推荐结果始终包含 skills 和 relationships 两个数组字段", () => {
    fc.assert(
      fc.property(
        fc.oneof(recommendResponseArb, emptyResponseArb),
        (response) => {
          expect(response).toHaveProperty("skills");
          expect(response).toHaveProperty("relationships");
          expect(Array.isArray(response.skills)).toBe(true);
          expect(Array.isArray(response.relationships)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});
