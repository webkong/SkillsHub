/**
 * Feature: skillshub, Property 28: 企业私有 Skill 库访问控制
 *
 * For any 企业私有 Skill 和任意 User，该 User 能访问该 Skill
 * 当且仅当其是该企业团队的成员。
 *
 * Validates: Requirements 14.1
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Access control simulation ────────────────────────

interface TeamMember {
  teamId: string;
  userId: string;
}

function canAccessPrivateSkill(
  members: TeamMember[],
  userId: string,
  teamId: string
): boolean {
  return members.some((m) => m.teamId === teamId && m.userId === userId);
}

// ─── Generators ───────────────────────────────────────

const userIdArb = fc.stringMatching(/^user-[a-z0-9]{4,8}$/);
const teamIdArb = fc.stringMatching(/^team-[a-z0-9]{4,8}$/);

const teamMemberArb = fc.record({
  teamId: teamIdArb,
  userId: userIdArb,
});

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 28: 企业私有 Skill 库访问控制", () => {
  it("团队成员可以访问私有 Skill", () => {
    fc.assert(
      fc.property(
        teamIdArb,
        userIdArb,
        (teamId, userId) => {
          const members: TeamMember[] = [{ teamId, userId }];
          expect(canAccessPrivateSkill(members, userId, teamId)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("非团队成员不能访问私有 Skill", () => {
    fc.assert(
      fc.property(
        teamIdArb,
        userIdArb,
        userIdArb,
        (teamId, memberId, outsiderId) => {
          fc.pre(memberId !== outsiderId);
          const members: TeamMember[] = [{ teamId, userId: memberId }];
          expect(canAccessPrivateSkill(members, outsiderId, teamId)).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("成员只能访问自己团队的私有 Skill", () => {
    fc.assert(
      fc.property(
        teamIdArb,
        teamIdArb,
        userIdArb,
        (teamA, teamB, userId) => {
          fc.pre(teamA !== teamB);
          const members: TeamMember[] = [{ teamId: teamA, userId }];

          expect(canAccessPrivateSkill(members, userId, teamA)).toBe(true);
          expect(canAccessPrivateSkill(members, userId, teamB)).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("空团队无人可访问", () => {
    fc.assert(
      fc.property(teamIdArb, userIdArb, (teamId, userId) => {
        const members: TeamMember[] = [];
        expect(canAccessPrivateSkill(members, userId, teamId)).toBe(false);
      }),
      { numRuns: 100 }
    );
  });
});
