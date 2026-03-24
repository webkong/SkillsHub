/**
 * Feature: skillshub, Property 20: Stack 批量安装完整性
 *
 * For any Skill Stack，执行批量安装后，本地应包含该 Stack 中的所有 Skill。
 *
 * Validates: Requirements 9.3
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Types ────────────────────────────────────────────

interface StackSkill {
  name: string;
  version: string;
}

interface InstalledSkill {
  name: string;
  version: string;
}

// ─── In-memory CLI store ──────────────────────────────

class CliStore {
  private skills: Map<string, InstalledSkill> = new Map();

  install(name: string, version: string) {
    this.skills.set(name, { name, version });
  }

  has(name: string): boolean {
    return this.skills.has(name);
  }

  get(name: string): InstalledSkill | undefined {
    return this.skills.get(name);
  }

  list(): InstalledSkill[] {
    return Array.from(this.skills.values());
  }

  /** 批量安装 Stack 中所有 Skill */
  installStack(stackSkills: StackSkill[]) {
    for (const skill of stackSkills) {
      if (!this.has(skill.name)) {
        this.install(skill.name, skill.version);
      }
    }
  }
}

// ─── Generators ───────────────────────────────────────

const stackSkillArb = fc.record({
  name: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
  version: fc
    .tuple(
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 })
    )
    .map(([a, b, c]) => `${a}.${b}.${c}`),
});

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 20: Stack 批量安装完整性", () => {
  it("批量安装后本地包含 Stack 中所有 Skill", () => {
    fc.assert(
      fc.property(
        fc.array(stackSkillArb, { minLength: 1, maxLength: 15 }),
        (stackSkills) => {
          const store = new CliStore();

          // 去重
          const unique = new Map<string, StackSkill>();
          for (const s of stackSkills) unique.set(s.name, s);
          const uniqueSkills = Array.from(unique.values());

          store.installStack(uniqueSkills);

          // 所有 Stack 中的 Skill 都已安装
          for (const skill of uniqueSkills) {
            expect(store.has(skill.name)).toBe(true);
            expect(store.get(skill.name)!.version).toBe(skill.version);
          }

          // 安装数量一致
          expect(store.list().length).toBe(uniqueSkills.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("已安装的 Skill 不会被重复安装（保留原版本）", () => {
    fc.assert(
      fc.property(
        stackSkillArb,
        fc.stringMatching(/^[0-9]+\.[0-9]+\.[0-9]+$/),
        (skill, preVersion) => {
          const store = new CliStore();

          // 预先安装一个旧版本
          store.install(skill.name, preVersion);

          // 批量安装包含同名 Skill
          store.installStack([skill]);

          // 版本应保持为预安装的版本（不覆盖）
          expect(store.get(skill.name)!.version).toBe(preVersion);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("空 Stack 安装后本地列表不变", () => {
    fc.assert(
      fc.property(
        fc.array(stackSkillArb, { minLength: 0, maxLength: 5 }),
        (preInstalled) => {
          const store = new CliStore();
          for (const s of preInstalled) store.install(s.name, s.version);

          const beforeCount = store.list().length;
          store.installStack([]);
          expect(store.list().length).toBe(beforeCount);
        }
      ),
      { numRuns: 100 }
    );
  });
});
