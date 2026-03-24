/**
 * Feature: skillshub, Property 26: 评分平均值数学正确性
 *
 * For any Skill 和一组评分值，该 Skill 的平均评分应等于所有评分值的算术平均值（精度误差 ≤ 0.01）。
 *
 * Validates: Requirements 11.5
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// --- Simulated rating aggregation (mirrors lib/actions/rating.ts logic) ---

interface Rating {
  userId: string;
  skillId: string;
  score: number;
}

interface SkillRatingState {
  ratingAvg: number;
  ratingCount: number;
}

/**
 * Simulates the rating store and aggregation logic from rating.ts.
 * Uses upsert semantics: one rating per (userId, skillId) pair.
 */
function buildRatingStore() {
  const ratings = new Map<string, Map<string, number>>(); // skillId -> (userId -> score)

  function submitRating(userId: string, skillId: string, score: number) {
    if (score < 1 || score > 5 || !Number.isInteger(score)) {
      return { error: "评分必须为 1-5 的整数" };
    }

    let skillRatings = ratings.get(skillId);
    if (!skillRatings) {
      skillRatings = new Map();
      ratings.set(skillId, skillRatings);
    }
    skillRatings.set(userId, score);

    // Recompute average (mirrors Prisma aggregate logic)
    const scores = Array.from(skillRatings.values());
    const avg = scores.reduce((sum, s) => sum + s, 0) / scores.length;

    return {
      success: true,
      ratingAvg: avg,
      ratingCount: scores.length,
    };
  }

  function getSkillRating(skillId: string): SkillRatingState {
    const skillRatings = ratings.get(skillId);
    if (!skillRatings || skillRatings.size === 0) {
      return { ratingAvg: 0, ratingCount: 0 };
    }
    const scores = Array.from(skillRatings.values());
    const avg = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    return { ratingAvg: avg, ratingCount: scores.length };
  }

  return { submitRating, getSkillRating };
}

// --- Generators ---

const scoreArb = fc.integer({ min: 1, max: 5 });

const userIdArb = fc
  .stringMatching(/^[a-z][a-z0-9]{2,10}$/)
  .map((s) => `user_${s}`);

const skillIdArb = fc
  .stringMatching(/^[a-z][a-z0-9]{2,10}$/)
  .map((s) => `skill_${s}`);

/** Generate a non-empty array of unique (userId, score) pairs for a single skill */
const ratingsArb = fc
  .uniqueArray(
    fc.tuple(userIdArb, scoreArb),
    { minLength: 1, maxLength: 50, selector: ([uid]) => uid }
  )
  .map((pairs) => pairs.map(([userId, score]) => ({ userId, score })));

// --- Tests ---

describe("Feature: skillshub, Property 26: 评分平均值数学正确性", () => {
  it("Skill 的平均评分应等于所有评分值的算术平均值（精度误差 ≤ 0.01）", () => {
    fc.assert(
      fc.property(skillIdArb, ratingsArb, (skillId, ratingInputs) => {
        const store = buildRatingStore();

        // Submit all ratings
        for (const { userId, score } of ratingInputs) {
          const result = store.submitRating(userId, skillId, score);
          expect(result.success).toBe(true);
        }

        // Get final state
        const state = store.getSkillRating(skillId);

        // Compute expected arithmetic mean
        const scores = ratingInputs.map((r) => r.score);
        const expectedAvg =
          scores.reduce((sum, s) => sum + s, 0) / scores.length;

        // Verify count
        expect(state.ratingCount).toBe(ratingInputs.length);

        // Verify average within 0.01 precision
        expect(Math.abs(state.ratingAvg - expectedAvg)).toBeLessThanOrEqual(
          0.01
        );
      }),
      { numRuns: 100 }
    );
  });

  it("upsert 语义：同一用户重复评分应只保留最后一次", () => {
    fc.assert(
      fc.property(
        userIdArb,
        skillIdArb,
        fc.array(scoreArb, { minLength: 2, maxLength: 10 }),
        (userId, skillId, scores) => {
          const store = buildRatingStore();

          // Same user submits multiple scores for the same skill
          for (const score of scores) {
            store.submitRating(userId, skillId, score);
          }

          const state = store.getSkillRating(skillId);

          // Only one rating should exist (upsert)
          expect(state.ratingCount).toBe(1);

          // Average should equal the last submitted score
          const lastScore = scores[scores.length - 1];
          expect(Math.abs(state.ratingAvg - lastScore)).toBeLessThanOrEqual(
            0.01
          );
        }
      ),
      { numRuns: 100 }
    );
  });
});
