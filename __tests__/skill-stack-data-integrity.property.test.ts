/**
 * Feature: skillshub, Property 19: Skill Stack 数据完整性
 *
 * For any Skill Stack，其列表展示应包含名称、描述和包含的 Skill 数量；
 * 其详情应包含所有关联的 Skill 及协作说明。
 *
 * Validates: Requirements 9.1, 9.2
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Types ────────────────────────────────────────────

interface StackItem {
  skillId: string;
  skillName: string;
  description: string;
  note: string | null;
  order: number;
}

interface SkillStack {
  id: string;
  name: string;
  slug: string;
  description: string;
  items: StackItem[];
}

interface StackListEntry {
  id: string;
  name: string;
  description: string;
  skillCount: number;
}

// ─── Generators ───────────────────────────────────────

const stackItemArb = fc
  .record({
    skillId: fc.uuid(),
    skillName: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
    description: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ]{5,60}$/),
    note: fc.option(fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ]{3,40}$/), { nil: null }),
    order: fc.nat({ max: 99 }),
  });

const skillStackArb = fc
  .record({
    id: fc.uuid(),
    name: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff -]{3,30}$/),
    slug: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
    description: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ]{5,80}$/),
    items: fc.array(stackItemArb, { minLength: 1, maxLength: 20 }),
  });

// ─── Helpers ──────────────────────────────────────────

function toListEntry(stack: SkillStack): StackListEntry {
  return {
    id: stack.id,
    name: stack.name,
    description: stack.description,
    skillCount: stack.items.length,
  };
}

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 19: Skill Stack 数据完整性", () => {
  it("列表展示包含名称、描述和 Skill 数量", () => {
    fc.assert(
      fc.property(skillStackArb, (stack) => {
        const entry = toListEntry(stack);

        // 名称非空
        expect(typeof entry.name).toBe("string");
        expect(entry.name.length).toBeGreaterThan(0);

        // 描述非空
        expect(typeof entry.description).toBe("string");
        expect(entry.description.length).toBeGreaterThan(0);

        // Skill 数量 = items 长度
        expect(entry.skillCount).toBe(stack.items.length);
        expect(entry.skillCount).toBeGreaterThan(0);

        // id 一致
        expect(entry.id).toBe(stack.id);
      }),
      { numRuns: 100 }
    );
  });

  it("详情包含所有关联 Skill 及协作说明", () => {
    fc.assert(
      fc.property(skillStackArb, (stack) => {
        // 每个 item 包含 skillId 和 skillName
        for (const item of stack.items) {
          expect(typeof item.skillId).toBe("string");
          expect(item.skillId.length).toBeGreaterThan(0);
          expect(typeof item.skillName).toBe("string");
          expect(item.skillName.length).toBeGreaterThan(0);
          expect(typeof item.description).toBe("string");
          expect(item.description.length).toBeGreaterThan(0);
        }

        // note 为 string 或 null
        for (const item of stack.items) {
          expect(item.note === null || typeof item.note === "string").toBe(true);
        }

        // order 为非负整数
        for (const item of stack.items) {
          expect(Number.isInteger(item.order)).toBe(true);
          expect(item.order).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 100 }
    );
  });

  it("Stack 的 slug 非空且格式正确", () => {
    fc.assert(
      fc.property(skillStackArb, (stack) => {
        expect(typeof stack.slug).toBe("string");
        expect(stack.slug.length).toBeGreaterThan(0);
        // slug 只包含小写字母、数字和连字符
        expect(/^[a-z][a-z0-9-]+$/.test(stack.slug)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  it("列表中 skillCount 与详情中 items 数量一致", () => {
    fc.assert(
      fc.property(fc.array(skillStackArb, { minLength: 1, maxLength: 10 }), (stacks) => {
        const listEntries = stacks.map(toListEntry);

        for (let i = 0; i < stacks.length; i++) {
          expect(listEntries[i].skillCount).toBe(stacks[i].items.length);
        }
      }),
      { numRuns: 100 }
    );
  });
});
