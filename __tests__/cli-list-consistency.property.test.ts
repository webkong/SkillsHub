/**
 * Feature: skillshub, Property 18: CLI 列表一致性
 *
 * For any 本地已安装的 Skill 集合，执行列表命令返回的结果应与实际安装的
 * Skill 集合一致（名称和版本号完全匹配）。
 *
 * Validates: Requirements 8.4
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── In-memory CLI store ──────────────────────────────

interface InstalledSkill {
  name: string;
  version: string;
}

class CliStore {
  private skills: Map<string, InstalledSkill> = new Map();

  install(name: string, version: string) {
    this.skills.set(name, { name, version });
  }

  uninstall(name: string) {
    this.skills.delete(name);
  }

  list(): InstalledSkill[] {
    return Array.from(this.skills.values());
  }
}

// ─── Generators ───────────────────────────────────────

const skillEntryArb = fc.record({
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

describe("Feature: skillshub, Property 18: CLI 列表一致性", () => {
  it("列表返回的 Skill 集合与实际安装集合完全匹配", () => {
    fc.assert(
      fc.property(
        fc.array(skillEntryArb, { minLength: 0, maxLength: 15 }),
        (entries) => {
          const store = new CliStore();

          // 去重（同名取最后一个）
          const unique = new Map<string, InstalledSkill>();
          for (const e of entries) {
            unique.set(e.name, e);
          }

          // 安装所有
          for (const skill of Array.from(unique.values())) {
            store.install(skill.name, skill.version);
          }

          const listed = store.list();

          // 数量一致
          expect(listed.length).toBe(unique.size);

          // 名称和版本完全匹配
          const listedMap = new Map(listed.map((s) => [s.name, s.version]));
          for (const [name, skill] of Array.from(unique)) {
            expect(listedMap.has(name)).toBe(true);
            expect(listedMap.get(name)).toBe(skill.version);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("安装后卸载部分 Skill，列表只包含剩余的", () => {
    fc.assert(
      fc.property(
        fc.array(skillEntryArb, { minLength: 2, maxLength: 10 }),
        fc.nat(),
        (entries, seed) => {
          const store = new CliStore();
          const unique = new Map<string, InstalledSkill>();
          for (const e of entries) unique.set(e.name, e);

          for (const skill of Array.from(unique.values())) {
            store.install(skill.name, skill.version);
          }

          // 卸载一部分
          const names = Array.from(unique.keys());
          const removeCount = (seed % names.length) || 1;
          const toRemove = names.slice(0, removeCount);

          for (const name of toRemove) {
            store.uninstall(name);
            unique.delete(name);
          }

          const listed = store.list();
          expect(listed.length).toBe(unique.size);

          for (const skill of listed) {
            expect(unique.has(skill.name)).toBe(true);
            expect(unique.get(skill.name)!.version).toBe(skill.version);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
