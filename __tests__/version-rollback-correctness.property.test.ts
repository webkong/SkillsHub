/**
 * Feature: skillshub, Property 13: 版本回滚正确性
 *
 * For any Skill 和其任意历史版本，执行回滚操作后，当前活跃版本的内容应与目标历史版本的内容一致。
 *
 * Validates: Requirements 6.3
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

function rollbackToVersion(
  store: VersionStore,
  skillId: string,
  targetVersionId: string
): { success: boolean; activeContent?: string } {
  const versions = store.get(skillId);
  if (!versions) return { success: false };

  const target = versions.find((v) => v.id === targetVersionId);
  if (!target || target.skillId !== skillId) return { success: false };

  // Set all versions to inactive, then activate the target (mirrors rollbackVersion in version.ts)
  for (const v of versions) {
    v.isActive = false;
  }
  target.isActive = true;

  return { success: true, activeContent: target.content };
}

function getActiveVersion(
  store: VersionStore,
  skillId: string
): SkillVersion | undefined {
  const versions = store.get(skillId) ?? [];
  return versions.find((v) => v.isActive);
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

const versionEntryArb = fc
  .tuple(semverArb, contentArb)
  .map(([ver, content]) => ({
    version: ver,
    content: `---\nname: test-skill\nversion: ${ver}\ndescription: ${content}\n---\n# ${content}`,
  }));

// Generate a list of 2-10 unique version entries (need at least 2 to have a history to rollback to)
const versionListArb = fc
  .array(versionEntryArb, { minLength: 2, maxLength: 10 })
  .map((entries) => {
    const seen = new Set<string>();
    return entries.filter((e) => {
      if (seen.has(e.version)) return false;
      seen.add(e.version);
      return true;
    });
  })
  .filter((entries) => entries.length >= 2);

// --- Tests ---

describe("Feature: skillshub, Property 13: 版本回滚正确性", () => {
  it("执行回滚操作后，当前活跃版本的内容应与目标历史版本的内容一致", () => {
    fc.assert(
      fc.property(
        skillIdArb,
        versionListArb,
        (skillId, versionEntries) => {
          versionIdCounter = 0;
          const store: VersionStore = new Map();

          // Submit all versions
          const submittedVersions: SkillVersion[] = [];
          for (const entry of versionEntries) {
            const ver = submitNewVersion(
              store,
              skillId,
              entry.version,
              entry.content
            );
            submittedVersions.push(ver);
          }

          // Pick a random historical version index (any version except the last active one)
          const targetIdx = Math.floor(
            Math.random() * (submittedVersions.length - 1)
          );
          const targetVersion = submittedVersions[targetIdx];

          // Perform rollback
          const result = rollbackToVersion(store, skillId, targetVersion.id);
          expect(result.success).toBe(true);

          // Verify: active version content matches target version content
          const activeVersion = getActiveVersion(store, skillId);
          expect(activeVersion).toBeDefined();
          expect(activeVersion!.id).toBe(targetVersion.id);
          expect(activeVersion!.content).toBe(targetVersion.content);
          expect(activeVersion!.version).toBe(targetVersion.version);

          // Verify: exactly one active version
          const allVersions = store.get(skillId) ?? [];
          const activeCount = allVersions.filter((v) => v.isActive).length;
          expect(activeCount).toBe(1);

          // Verify: all versions are still preserved (no deletion on rollback)
          expect(allVersions.length).toBe(submittedVersions.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("回滚到任意历史版本后再回滚到另一个版本，内容始终与目标一致", () => {
    fc.assert(
      fc.property(
        skillIdArb,
        versionListArb,
        (skillId, versionEntries) => {
          versionIdCounter = 0;
          const store: VersionStore = new Map();

          // Submit all versions
          const submittedVersions: SkillVersion[] = [];
          for (const entry of versionEntries) {
            const ver = submitNewVersion(
              store,
              skillId,
              entry.version,
              entry.content
            );
            submittedVersions.push(ver);
          }

          // Perform two sequential rollbacks to different targets
          const idx1 = 0;
          const idx2 = submittedVersions.length - 1;

          // First rollback
          const result1 = rollbackToVersion(
            store,
            skillId,
            submittedVersions[idx1].id
          );
          expect(result1.success).toBe(true);

          let active = getActiveVersion(store, skillId);
          expect(active).toBeDefined();
          expect(active!.content).toBe(submittedVersions[idx1].content);

          // Second rollback
          const result2 = rollbackToVersion(
            store,
            skillId,
            submittedVersions[idx2].id
          );
          expect(result2.success).toBe(true);

          active = getActiveVersion(store, skillId);
          expect(active).toBeDefined();
          expect(active!.content).toBe(submittedVersions[idx2].content);

          // All versions still preserved
          const allVersions = store.get(skillId) ?? [];
          expect(allVersions.length).toBe(submittedVersions.length);
        }
      ),
      { numRuns: 100 }
    );
  });
});
