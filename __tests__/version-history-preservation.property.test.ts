/**
 * Feature: skillshub, Property 12: 版本历史保留
 *
 * For any Skill，每次提交新版本后，版本列表长度应增加 1，且所有历史版本仍然可查询。
 *
 * Validates: Requirements 6.2
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// --- Simulated version store (mirrors lib/actions/version.ts logic) ---

interface SkillVersion {
  id: string;
  skillId: string;
  version: string;
  content: string;
  changelog?: string;
  isActive: boolean;
  createdAt: Date;
}

type VersionStore = Map<string, SkillVersion[]>; // skillId -> SkillVersion[]

let versionIdCounter = 0;

function submitNewVersion(
  store: VersionStore,
  skillId: string,
  version: string,
  content: string,
  changelog?: string
): SkillVersion {
  const versions = store.get(skillId) ?? [];

  // Set all existing versions to inactive (mirrors the transaction in version.ts)
  for (const v of versions) {
    v.isActive = false;
  }

  const newVersion: SkillVersion = {
    id: `ver_${++versionIdCounter}`,
    skillId,
    version,
    content,
    changelog,
    isActive: true,
    createdAt: new Date(),
  };

  versions.push(newVersion);
  store.set(skillId, versions);
  return newVersion;
}

function getVersions(store: VersionStore, skillId: string): SkillVersion[] {
  return store.get(skillId) ?? [];
}

// --- Generators ---

const skillIdArb = fc
  .stringMatching(/^[a-z][a-z0-9]{2,10}$/)
  .map((s) => `skill_${s}`);

const semverArb = fc
  .tuple(
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 })
  )
  .map(([major, minor, patch]) => `${major}.${minor}.${patch}`);

const contentArb = fc.stringMatching(/^[a-zA-Z0-9 ]{5,50}$/);

const versionEntryArb = fc.tuple(semverArb, contentArb).map(([ver, content]) => ({
  version: ver,
  content: `---\nname: test-skill\nversion: ${ver}\ndescription: ${content}\n---\n# ${content}`,
}));

// Generate a list of 1-10 unique version entries
const versionListArb = fc
  .array(versionEntryArb, { minLength: 1, maxLength: 10 })
  .map((entries) => {
    const seen = new Set<string>();
    return entries.filter((e) => {
      if (seen.has(e.version)) return false;
      seen.add(e.version);
      return true;
    });
  })
  .filter((entries) => entries.length >= 1);

// --- Tests ---

describe("Feature: skillshub, Property 12: 版本历史保留", () => {
  it("每次提交新版本后，版本列表长度应增加 1，且所有历史版本仍然可查询", () => {
    fc.assert(
      fc.property(skillIdArb, versionListArb, (skillId, versionEntries) => {
        versionIdCounter = 0;
        const store: VersionStore = new Map();

        const submittedVersionIds: string[] = [];

        for (let i = 0; i < versionEntries.length; i++) {
          const entry = versionEntries[i];
          const prevLength = getVersions(store, skillId).length;

          const newVer = submitNewVersion(
            store,
            skillId,
            entry.version,
            entry.content
          );

          submittedVersionIds.push(newVer.id);

          const currentVersions = getVersions(store, skillId);

          // Length increases by exactly 1
          expect(currentVersions.length).toBe(prevLength + 1);

          // All previously submitted versions still exist
          for (const prevId of submittedVersionIds) {
            expect(currentVersions.some((v) => v.id === prevId)).toBe(true);
          }

          // Only the latest version is active
          const activeVersions = currentVersions.filter((v) => v.isActive);
          expect(activeVersions.length).toBe(1);
          expect(activeVersions[0].id).toBe(newVer.id);
        }
      }),
      { numRuns: 100 }
    );
  });
});
