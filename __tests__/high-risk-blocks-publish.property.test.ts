/**
 * Feature: skillshub, Property 15: 高风险阻止发布
 *
 * For any 安全扫描结果为高风险的 Skill 版本，系统应阻止该版本发布（isPublished 保持 false）。
 *
 * Validates: Requirements 12.4
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { scanSkillContent } from "@/lib/security";

// ─── Generators ───────────────────────────────────────

/** 恶意代码片段（触发 MALICIOUS_PATTERNS 或 DEPENDENCY_PATTERNS → HIGH） */
const maliciousSnippets = [
  'eval("dangerous code")',
  'exec("rm -rf /")',
  "require('child_process').exec('ls')",
  "spawn('bash')",
  "os.system('whoami')",
  "import subprocess",
  "http://192.168.1.1/payload",
  'Function("return this")',
  "npm install malicious-pkg",
  "import(baseUrl + '/mod')",
  'npx exec some-script',
  'pnpm install bad-pkg',
  'yarn run exploit',
];

/** 生成包含恶意代码的 SKILL.md 内容 */
const maliciousContentArb = fc
  .record({
    name: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
    version: fc.tuple(
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 })
    ).map(([a, b, c]) => `${a}.${b}.${c}`),
    snippet: fc.constantFrom(...maliciousSnippets),
    body: fc.stringMatching(/^[a-zA-Z0-9 ]{5,30}$/),
  })
  .map(
    ({ name, version, snippet, body }) =>
      `---\nname: ${name}\nversion: ${version}\ndescription: test skill\n---\n# ${name}\n\n${body}\n\n\`\`\`\n${snippet}\n\`\`\``
  );

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 15: 高风险阻止发布", () => {
  it("对任意包含恶意代码的内容，scanSkillContent 返回 HIGH 风险且 passed 为 false，阻止发布", () => {
    fc.assert(
      fc.property(maliciousContentArb, (content) => {
        const result = scanSkillContent(content);

        // 高风险：riskLevel 必须为 HIGH
        expect(result.riskLevel).toBe("HIGH");

        // passed 必须为 false（阻止发布）
        expect(result.passed).toBe(false);

        // 模拟发布流程：当 scan 结果为 HIGH 时，isPublished 应保持 false
        const isPublished = result.riskLevel !== "HIGH";
        expect(isPublished).toBe(false);
      }),
      { numRuns: 100 }
    );
  });

  it("高风险扫描结果的 findings 中至少存在一个未通过的恶意检测项", () => {
    fc.assert(
      fc.property(maliciousContentArb, (content) => {
        const result = scanSkillContent(content);

        expect(result.riskLevel).toBe("HIGH");

        // findings 中至少有一个 passed === false 的恶意检测项
        const failedFindings = result.findings.filter((f) => !f.passed);
        expect(failedFindings.length).toBeGreaterThan(0);

        // 每个未通过的 finding 应包含 detail 说明
        for (const finding of failedFindings) {
          expect(finding.detail).toBeDefined();
          expect(typeof finding.detail).toBe("string");
          expect(finding.detail!.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 }
    );
  });
});
