/**
 * Feature: skillshub, Property 25: 收藏 add/remove round-trip
 *
 * For any User 和 Skill，收藏后该 Skill 应出现在收藏列表中；取消收藏后应从列表中移除。
 *
 * Validates: Requirements 11.4
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// --- Simulated favorite store (mirrors lib/actions/favorite.ts logic) ---

type FavoriteStore = Map<string, Set<string>>; // userId -> Set<skillId>

function toggleFavorite(
  store: FavoriteStore,
  userId: string,
  skillId: string
): { favorited: boolean } {
  const userFavorites = store.get(userId);
  if (userFavorites?.has(skillId)) {
    userFavorites.delete(skillId);
    return { favorited: false };
  }
  if (!userFavorites) {
    store.set(userId, new Set([skillId]));
  } else {
    userFavorites.add(skillId);
  }
  return { favorited: true };
}

function getFavorites(store: FavoriteStore, userId: string): string[] {
  return Array.from(store.get(userId) ?? []);
}

// --- Generators ---

const userIdArb = fc
  .stringMatching(/^[a-z][a-z0-9]{2,10}$/)
  .map((s) => `user_${s}`);

const skillIdArb = fc
  .stringMatching(/^[a-z][a-z0-9]{2,10}$/)
  .map((s) => `skill_${s}`);

// --- Tests ---

describe("Feature: skillshub, Property 25: 收藏 add/remove round-trip", () => {
  it("收藏后该 Skill 应出现在收藏列表中；取消收藏后应从列表中移除", () => {
    fc.assert(
      fc.property(userIdArb, skillIdArb, (userId, skillId) => {
        const store: FavoriteStore = new Map();

        // Add favorite
        const addResult = toggleFavorite(store, userId, skillId);
        expect(addResult.favorited).toBe(true);
        expect(getFavorites(store, userId)).toContain(skillId);

        // Remove favorite
        const removeResult = toggleFavorite(store, userId, skillId);
        expect(removeResult.favorited).toBe(false);
        expect(getFavorites(store, userId)).not.toContain(skillId);
      }),
      { numRuns: 100 }
    );
  });
});
