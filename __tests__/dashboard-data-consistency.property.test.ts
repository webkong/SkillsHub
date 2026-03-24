/**
 * Feature: skillshub, Property 24: 个人中心数据一致性
 *
 * For any 已登录 User，个人中心返回的收藏列表、发布的 Skill 列表应与数据库中该 User 的实际关联数据一致。
 *
 * Validates: Requirements 11.3
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// --- Types ---

interface Skill {
  id: string;
  name: string;
  description: string;
  downloads: number;
  ratingAvg: number;
  authorId: string;
}

interface Favorite {
  id: string;
  userId: string;
  skillId: string;
  createdAt: number; // timestamp for ordering
}

// --- Simulated database store ---

function buildDashboardStore() {
  const skills = new Map<string, Skill>();
  const favorites = new Map<string, Favorite>(); // favoriteId -> Favorite

  function addSkill(skill: Skill) {
    skills.set(skill.id, skill);
  }

  function addFavorite(userId: string, skillId: string, createdAt: number) {
    const key = `${userId}_${skillId}`;
    favorites.set(key, {
      id: key,
      userId,
      skillId,
      createdAt,
    });
  }

  // Mirrors: prisma.favorite.count({ where: { userId } })
  function getFavoriteCount(userId: string): number {
    let count = 0;
    Array.from(favorites.values()).forEach((fav) => {
      if (fav.userId === userId) count++;
    });
    return count;
  }

  // Mirrors: prisma.skill.count({ where: { authorId: userId } })
  function getPublishedCount(userId: string): number {
    let count = 0;
    Array.from(skills.values()).forEach((skill) => {
      if (skill.authorId === userId) count++;
    });
    return count;
  }

  // Mirrors: prisma.favorite.findMany with include skill, orderBy createdAt desc, take limit
  function getRecentFavorites(
    userId: string,
    limit: number
  ): Array<{ favoriteId: string; skill: Skill }> {
    const userFavs = Array.from(favorites.values())
      .filter((f) => f.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);

    return userFavs
      .map((f) => {
        const skill = skills.get(f.skillId);
        if (!skill) return null;
        return { favoriteId: f.id, skill };
      })
      .filter((x): x is { favoriteId: string; skill: Skill } => x !== null);
  }

  // Mirrors: the full dashboard query from app/dashboard/page.tsx
  function getDashboardData(userId: string) {
    return {
      favoriteCount: getFavoriteCount(userId),
      publishedCount: getPublishedCount(userId),
      recentFavorites: getRecentFavorites(userId, 5),
    };
  }

  // Direct data access for verification
  function getActualFavoriteSkillIds(userId: string): string[] {
    return Array.from(favorites.values())
      .filter((f) => f.userId === userId)
      .map((f) => f.skillId);
  }

  function getActualPublishedSkillIds(userId: string): string[] {
    return Array.from(skills.values())
      .filter((s) => s.authorId === userId)
      .map((s) => s.id);
  }

  return {
    addSkill,
    addFavorite,
    getDashboardData,
    getActualFavoriteSkillIds,
    getActualPublishedSkillIds,
  };
}

// --- Generators ---

const userIdArb = fc
  .stringMatching(/^[a-z][a-z0-9]{2,10}$/)
  .map((s) => `user_${s}`);

const skillIdArb = fc
  .stringMatching(/^[a-z][a-z0-9]{2,10}$/)
  .map((s) => `skill_${s}`);

const skillArb = (authorId: string) =>
  fc.record({
    id: skillIdArb,
    name: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
    description: fc.string({ minLength: 1, maxLength: 100 }),
    downloads: fc.integer({ min: 0, max: 100000 }),
    ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
    authorId: fc.constant(authorId),
  });

// --- Tests ---

describe("Feature: skillshub, Property 24: 个人中心数据一致性", () => {
  it("收藏数量应与数据库中该用户的实际收藏数一致", () => {
    fc.assert(
      fc.property(
        userIdArb,
        fc.array(skillIdArb, { minLength: 0, maxLength: 20 }),
        (userId, favoriteSkillIds) => {
          const store = buildDashboardStore();
          const uniqueSkillIds = Array.from(new Set(favoriteSkillIds));

          // Add skills and favorites
          uniqueSkillIds.forEach((skillId, i) => {
            store.addSkill({
              id: skillId,
              name: `skill-${skillId}`,
              description: "test",
              downloads: 0,
              ratingAvg: 0,
              authorId: "other_author",
            });
            store.addFavorite(userId, skillId, Date.now() + i);
          });

          const dashboard = store.getDashboardData(userId);
          const actualFavIds = store.getActualFavoriteSkillIds(userId);

          expect(dashboard.favoriteCount).toBe(actualFavIds.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("发布数量应与数据库中该用户实际发布的 Skill 数一致", () => {
    fc.assert(
      fc.property(
        userIdArb,
        fc.array(skillArb("placeholder"), { minLength: 0, maxLength: 20 }),
        (userId, skillTemplates) => {
          const store = buildDashboardStore();

          // Deduplicate by id and set correct authorId
          const seen = new Set<string>();
          for (const tpl of skillTemplates) {
            if (!seen.has(tpl.id)) {
              seen.add(tpl.id);
              store.addSkill({ ...tpl, authorId: userId });
            }
          }

          const dashboard = store.getDashboardData(userId);
          const actualPublished = store.getActualPublishedSkillIds(userId);

          expect(dashboard.publishedCount).toBe(actualPublished.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("最近收藏列表应与数据库中该用户的收藏按时间倒序取前5一致", () => {
    fc.assert(
      fc.property(
        userIdArb,
        fc.uniqueArray(skillIdArb, { minLength: 0, maxLength: 15 }),
        (userId, skillIds) => {
          const store = buildDashboardStore();

          // Add skills and favorites with incremental timestamps
          skillIds.forEach((skillId, i) => {
            store.addSkill({
              id: skillId,
              name: `skill-${skillId}`,
              description: "test desc",
              downloads: i * 10,
              ratingAvg: Math.min(5, i * 0.5),
              authorId: "other_author",
            });
            store.addFavorite(userId, skillId, 1000 + i);
          });

          const dashboard = store.getDashboardData(userId);

          // Expected: last 5 favorites in reverse chronological order
          const expectedIds = [...skillIds].reverse().slice(0, 5);

          expect(dashboard.recentFavorites.length).toBe(
            Math.min(skillIds.length, 5)
          );

          const dashboardSkillIds = dashboard.recentFavorites.map(
            (f) => f.skill.id
          );
          expect(dashboardSkillIds).toEqual(expectedIds);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("不同用户的数据应互相隔离", () => {
    fc.assert(
      fc.property(
        userIdArb,
        userIdArb,
        fc.uniqueArray(skillIdArb, { minLength: 1, maxLength: 10 }),
        fc.uniqueArray(skillIdArb, { minLength: 1, maxLength: 10 }),
        (userA, userB, skillIdsA, skillIdsB) => {
          // Ensure different users
          fc.pre(userA !== userB);

          const store = buildDashboardStore();

          // User A publishes and favorites their skills
          skillIdsA.forEach((id, i) => {
            store.addSkill({
              id: `a_${id}`,
              name: `skill-a-${id}`,
              description: "by A",
              downloads: 0,
              ratingAvg: 0,
              authorId: userA,
            });
            store.addFavorite(userA, `a_${id}`, 1000 + i);
          });

          // User B publishes and favorites their skills
          skillIdsB.forEach((id, i) => {
            store.addSkill({
              id: `b_${id}`,
              name: `skill-b-${id}`,
              description: "by B",
              downloads: 0,
              ratingAvg: 0,
              authorId: userB,
            });
            store.addFavorite(userB, `b_${id}`, 2000 + i);
          });

          const dashA = store.getDashboardData(userA);
          const dashB = store.getDashboardData(userB);

          // Counts should match each user's own data
          const uniqueA = new Set(skillIdsA).size;
          const uniqueB = new Set(skillIdsB).size;

          expect(dashA.favoriteCount).toBe(uniqueA);
          expect(dashA.publishedCount).toBe(uniqueA);
          expect(dashB.favoriteCount).toBe(uniqueB);
          expect(dashB.publishedCount).toBe(uniqueB);

          // Favorites should not leak between users
          const favIdsA = dashA.recentFavorites.map((f) => f.skill.id);
          const favIdsB = dashB.recentFavorites.map((f) => f.skill.id);

          for (const id of favIdsA) {
            expect(id.startsWith("a_")).toBe(true);
          }
          for (const id of favIdsB) {
            expect(id.startsWith("b_")).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
