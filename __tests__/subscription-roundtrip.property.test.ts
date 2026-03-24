/**
 * Feature: skillshub, Property 21: 订阅 subscribe/unsubscribe round-trip
 *
 * For any User 和订阅目标（Skill 或分类），订阅后该目标应出现在订阅列表中；
 * 退订后该目标应从订阅列表中移除。
 *
 * Validates: Requirements 10.1, 10.4
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Types ────────────────────────────────────────────

type SubscriptionType = "SKILL" | "CATEGORY";

interface Subscription {
  id: string;
  userId: string;
  type: SubscriptionType;
  targetId: string;
}

// ─── In-memory subscription store ─────────────────────

class SubscriptionStore {
  private subs: Map<string, Subscription> = new Map();
  private counter = 0;

  subscribe(userId: string, type: SubscriptionType, targetId: string): Subscription | null {
    const key = `${userId}:${type}:${targetId}`;
    if (this.subs.has(key)) return null; // 已订阅
    const sub: Subscription = {
      id: `sub-${++this.counter}`,
      userId,
      type,
      targetId,
    };
    this.subs.set(key, sub);
    return sub;
  }

  unsubscribe(userId: string, subscriptionId: string): boolean {
    for (const [key, sub] of Array.from(this.subs.entries())) {
      if (sub.id === subscriptionId && sub.userId === userId) {
        this.subs.delete(key);
        return true;
      }
    }
    return false;
  }

  list(userId: string): Subscription[] {
    const all = Array.from(this.subs.values());
    return all.filter((s) => s.userId === userId);
  }

  has(userId: string, type: SubscriptionType, targetId: string): boolean {
    return this.subs.has(`${userId}:${type}:${targetId}`);
  }
}

// ─── Generators ───────────────────────────────────────

const userIdArb = fc.stringMatching(/^user-[a-z0-9]{4,8}$/);
const targetIdArb = fc.uuid();
const subTypeArb = fc.constantFrom<SubscriptionType>("SKILL", "CATEGORY");

const subscribeActionArb = fc.record({
  userId: userIdArb,
  type: subTypeArb,
  targetId: targetIdArb,
});

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 21: 订阅 subscribe/unsubscribe round-trip", () => {
  it("订阅后目标出现在订阅列表中", () => {
    fc.assert(
      fc.property(subscribeActionArb, ({ userId, type, targetId }) => {
        const store = new SubscriptionStore();
        const sub = store.subscribe(userId, type, targetId);

        expect(sub).not.toBeNull();
        expect(store.has(userId, type, targetId)).toBe(true);

        const list = store.list(userId);
        expect(list.length).toBe(1);
        expect(list[0].targetId).toBe(targetId);
        expect(list[0].type).toBe(type);
      }),
      { numRuns: 100 }
    );
  });

  it("退订后目标从订阅列表中移除", () => {
    fc.assert(
      fc.property(subscribeActionArb, ({ userId, type, targetId }) => {
        const store = new SubscriptionStore();
        const sub = store.subscribe(userId, type, targetId)!;

        expect(store.has(userId, type, targetId)).toBe(true);

        const removed = store.unsubscribe(userId, sub.id);
        expect(removed).toBe(true);
        expect(store.has(userId, type, targetId)).toBe(false);
        expect(store.list(userId).length).toBe(0);
      }),
      { numRuns: 100 }
    );
  });

  it("重复订阅同一目标返回 null", () => {
    fc.assert(
      fc.property(subscribeActionArb, ({ userId, type, targetId }) => {
        const store = new SubscriptionStore();
        const first = store.subscribe(userId, type, targetId);
        const second = store.subscribe(userId, type, targetId);

        expect(first).not.toBeNull();
        expect(second).toBeNull();
        expect(store.list(userId).length).toBe(1);
      }),
      { numRuns: 100 }
    );
  });

  it("多次订阅/退订 round-trip 保持一致性", () => {
    fc.assert(
      fc.property(
        fc.array(subscribeActionArb, { minLength: 1, maxLength: 10 }),
        (actions) => {
          const store = new SubscriptionStore();
          const userId = actions[0].userId;

          // 订阅所有
          const subs: Subscription[] = [];
          for (const action of actions) {
            const sub = store.subscribe(userId, action.type, action.targetId);
            if (sub) subs.push(sub);
          }

          const listAfterSub = store.list(userId);
          expect(listAfterSub.length).toBe(subs.length);

          // 退订所有
          for (const sub of subs) {
            store.unsubscribe(userId, sub.id);
          }

          expect(store.list(userId).length).toBe(0);
        }
      ),
      { numRuns: 100 }
    );
  });
});
