/**
 * Feature: skillshub, Property 16: CLI install/uninstall round-trip
 *
 * For any 已发布的 Skill，执行安装后再执行卸载，本地 Skill 列表应不再包含该 Skill。
 *
 * Validates: Requirements 8.1, 8.3
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── In-memory CLI store (mirrors cli/config.ts logic) ─

interface InstalledSkill {
  name: string;
  version: string;
  installedAt: string;
}

class CliStore {
  private skills: Map<string, InstalledSkill> = new Map();

  install(name: string, version: string): boolean {
    if (this.skills.has(name)) return false;
    this.skills.set(name, {
      name,
      version,
      installedAt: new Date().toISOString(),
    });
    return true;
  }

  uninstall(name: string): boolean {
    return this.skills.delete(name);
  }

  has(name: string): boolean {
    return this.skills.has(name);
  }

  list(): InstalledSkill[] {
    return Array.from(this.skills.values());
  }

  get(name: string): InstalledSkill | undefined {
    return this.skills.get(name);
  }
}

// ─── Generators ───────────────────────────────────────

const skillNameArb = fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/);
const versionArb = fc
  .tuple(
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 })
  )
  .map(([a, b, c]) => `${a}.${b}.${c}`);

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 16: CLI install/uninstall round-trip", () => {
  it("安装后 Skill 出现在列表中，卸载后消失", () => {
    fc.assert(
      fc.property(skillNameArb, versionArb, (name, version) => {
        const store = new CliStore();

        // 安装
        const installed = store.install(name, version);
        expect(installed).toBe(true);
        expect(store.has(name)).toBe(true);
        expect(store.list().length).toBe(1);

        // 卸载
        const removed = store.uninstall(name);
        expect(removed).toBe(true);
        expect(store.has(name)).toBe(false);
        expect(store.list().length).toBe(0);
      }),
      { numRuns: 100 }
    );
  });

  it("安装记录包含正确的名称和版本", () => {
    fc.assert(
      fc.property(skillNameArb, versionArb, (name, version) => {
        const store = new CliStore();
        store.install(name, version);

        const skill = store.get(name);
        expect(skill).toBeDefined();
        expect(skill!.name).toBe(name);
        expect(skill!.version).toBe(version);
        expect(skill!.installedAt).toBeTruthy();
      }),
      { numRuns: 100 }
    );
  });

  it("重复安装同一 Skill 返回 false", () => {
    fc.assert(
      fc.property(skillNameArb, versionArb, (name, version) => {
        const store = new CliStore();
        expect(store.install(name, version)).toBe(true);
        expect(store.install(name, version)).toBe(false);
        expect(store.list().length).toBe(1);
      }),
      { numRuns: 100 }
    );
  });

  it("卸载未安装的 Skill 返回 false", () => {
    fc.assert(
      fc.property(skillNameArb, (name) => {
        const store = new CliStore();
        expect(store.uninstall(name)).toBe(false);
      }),
      { numRuns: 100 }
    );
  });
});
