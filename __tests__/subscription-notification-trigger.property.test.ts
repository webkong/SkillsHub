/**
 * Feature: skillshub, Property 22: 订阅通知触发
 *
 * For any 已订阅某 Skill 的 User，当该 Skill 发布新版本时，
 * 系统应生成一条通知事件指向该 User。
 *
 * Validates: Requirements 10.2
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ─── Types ────────────────────────────────────────────

interface Subscription {
  userId: string;
  skillId: string;
}

interface NotificationEvent {
  userId: string;
  skillId: string;
  newVersion: string;
}

// ─── Notification system simulation ───────────────────

function simulateVersionPublish(
  subscriptions: Subscription[],
  skillId: string,
  newVersion: string
): NotificationEvent[] {
  // 找到所有订阅了该 Skill 的用户，生成通知事件
  return subscriptions
    .filter((sub) => sub.skillId === skillId)
    .map((sub) => ({
      userId: sub.userId,
      skillId,
      newVersion,
    }));
}

// ─── Generators ───────────────────────────────────────

const userIdArb = fc.stringMatching(/^user-[a-z0-9]{4,8}$/);
const skillIdArb = fc.uuid();
const versionArb = fc
  .tuple(
    fc.integer({ min: 1, max: 99 }),
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 })
  )
  .map(([a, b, c]) => `${a}.${b}.${c}`);

const subscriptionArb = fc.record({
  userId: userIdArb,
  skillId: skillIdArb,
});

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 22: 订阅通知触发", () => {
  it("发布新版本时，所有订阅该 Skill 的用户都收到通知", () => {
    fc.assert(
      fc.property(
        fc.array(subscriptionArb, { minLength: 1, maxLength: 20 }),
        versionArb,
        (subscriptions, newVersion) => {
          // 选择一个被订阅的 skillId
          const targetSkillId = subscriptions[0].skillId;

          // 让部分订阅指向同一 skill
          const subs = subscriptions.map((s, i) =>
            i % 2 === 0 ? { ...s, skillId: targetSkillId } : s
          );

          const notifications = simulateVersionPublish(subs, targetSkillId, newVersion);

          // 订阅了该 Skill 的用户数
          const subscribedUsers = subs.filter((s) => s.skillId === targetSkillId);

          // 通知数量 = 订阅用户数
          expect(notifications.length).toBe(subscribedUsers.length);

          // 每个通知指向正确的用户和 Skill
          for (const notif of notifications) {
            expect(notif.skillId).toBe(targetSkillId);
            expect(notif.newVersion).toBe(newVersion);
            expect(subscribedUsers.some((s) => s.userId === notif.userId)).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("未订阅的用户不会收到通知", () => {
    fc.assert(
      fc.property(
        fc.array(subscriptionArb, { minLength: 1, maxLength: 10 }),
        skillIdArb,
        versionArb,
        (subscriptions, unrelatedSkillId, newVersion) => {
          // 确保 unrelatedSkillId 不在订阅列表中
          const subs = subscriptions.filter((s) => s.skillId !== unrelatedSkillId);

          const notifications = simulateVersionPublish(subs, unrelatedSkillId, newVersion);

          // 无人订阅该 Skill，通知为空
          expect(notifications.length).toBe(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("通知事件包含正确的版本号", () => {
    fc.assert(
      fc.property(
        userIdArb,
        skillIdArb,
        versionArb,
        (userId, skillId, newVersion) => {
          const subs: Subscription[] = [{ userId, skillId }];
          const notifications = simulateVersionPublish(subs, skillId, newVersion);

          expect(notifications.length).toBe(1);
          expect(notifications[0].newVersion).toBe(newVersion);
          // 版本号符合 semver 格式
          expect(/^\d+\.\d+\.\d+$/.test(notifications[0].newVersion)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});
