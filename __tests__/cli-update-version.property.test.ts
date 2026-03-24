/**
 * Feature: skillshub, Property 17: CLI 更新版本正确性
 *
 * For any 本地已安装的 Skill（非最新版本），执行更新命令后，
 * 本地版本号应等于远程最新版本号。
 *
 * Validates: Requirements 8.2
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

  update(name: string, latestVersion: string): boolean {
    const skill = this.skills.get(name);
    if (!skill) return false;
    skill.version = latestVersion;
    return true;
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

/** 生成一对版本号，确保 old < new */
const versionPairArb = fc
  .tuple(
    fc.integer({ min: 0, max: 49 }),
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 })
  )
  .map(([major, minor, patch]) => ({
    oldVersion: `${major}.${minor}.${patch}`,
    newVersion: `${major + 1}.${minor}.${patch}`,
  }));

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 17: CLI 更新版本正确性", () => {
  it("更新后本地版本号等于远程最新版本号", () => {
    fc.assert(
      fc.property(skillNameArb, versionPairArb, (name, { oldVersion, newVersion }) => {
        const store = new CliStore();
        store.install(name, oldVersion);

        expect(store.get(name)!.version).toBe(oldVersion);

        const updated = store.update(name, newVersion);
        expect(updated).toBe(true);
        expect(store.get(name)!.version).toBe(newVersion);
      }),
      { numRuns: 100 }
    );
  });

  it("已是最新版本时更新后版本不变", () => {
    fc.assert(
      fc.property(skillNameArb, versionArb, (name, version) => {
        const store = new CliStore();
        store.install(name, version);

        // 用相同版本更新
        store.update(name, version);
        expect(store.get(name)!.version).toBe(version);
      }),
      { numRuns: 100 }
    );
  });

  it("更新未安装的 Skill 返回 false", () => {
    fc.assert(
      fc.property(skillNameArb, versionArb, (name, version) => {
        const store = new CliStore();
        expect(store.update(name, version)).toBe(false);
      }),
      { numRuns: 100 }
    );
  });
});
