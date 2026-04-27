/**
 * Feature: skillshub, Property 14: 发布触发安全扫描
 *
 * For any 新发布的 Skill 或新版本，系统应自动创建对应的安全扫描报告记录，且报告包含风险等级和风险项列表。
 *
 * Validates: Requirements 6.4, 12.1, 12.2
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { scanSkillContent } from "@/lib/security";

// ─── Generators ───────────────────────────────────────

/** 生成安全的 SKILL.md 内容（不含任何恶意/敏感模式） */
const safeContentArb = fc
  .record({
    name: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
    version: fc.tuple(
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 })
    ).map(([a, b, c]) => `${a}.${b}.${c}`),
    description: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ]{5,60}$/),
    body: fc.stringMatching(/^[a-zA-Z0-9\u4e00-\u9fff ,.\n]{10,100}$/),
  })
  .map(
    ({ name, version, description, body }) =>
      `---\nname: ${name}\nversion: ${version}\ndescription: ${description}\n---\n# ${name}\n\n${body}`
  );

/** 恶意代码片段 */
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
  "require(path + '/evil')",
  "import(baseUrl + '/mod')",
];

/** 敏感权限片段（非恶意但触发 MEDIUM） */
const sensitiveSnippets = [
  "fs.readFile('/etc/passwd')",
  "process.env.SECRET_KEY",
  "API_KEY=abc123",
  "keychain access",
];

/** 生成包含恶意代码的内容 */
const maliciousContentArb = fc
  .record({
    name: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
    version: fc.constant("1.0.0"),
    snippet: fc.constantFrom(...maliciousSnippets),
    body: fc.stringMatching(/^[a-zA-Z0-9 ]{5,30}$/),
  })
  .map(
    ({ name, version, snippet, body }) =>
      `---\nname: ${name}\nversion: ${version}\ndescription: test\n---\n# ${name}\n\n${body}\n\n\`\`\`\n${snippet}\n\`\`\``
  );

/** 生成包含敏感权限的内容（无恶意代码） */
const sensitiveContentArb = fc
  .record({
    name: fc.stringMatching(/^[a-z][a-z0-9-]{2,20}$/),
    version: fc.constant("1.0.0"),
    snippet: fc.constantFrom(...sensitiveSnippets),
    body: fc.stringMatching(/^[a-zA-Z0-9 ]{5,30}$/),
  })
  .map(
    ({ name, version, snippet, body }) =>
      `---\nname: ${name}\nversion: ${version}\ndescription: test\n---\n# ${name}\n\n${body}\n\n\`\`\`\n${snippet}\n\`\`\``
  );

/** 混合生成器：随机生成安全、敏感或恶意内容 */
const anySkillContentArb = fc.oneof(
  { weight: 3, arbitrary: safeContentArb },
  { weight: 2, arbitrary: sensitiveContentArb },
  { weight: 3, arbitrary: maliciousContentArb }
);

// ─── Tests ────────────────────────────────────────────

describe("Feature: skillshub, Property 14: 发布触发安全扫描", () => {
  it("普通说明文字中的风险关键词不应被当作高风险代码", () => {
    const content = [
      "---",
      "name: safe-doc",
      "version: 1.0.0",
      "description: document safe shell behavior",
      "---",
      "",
      "# Safe docs",
      "",
      "This skill explains how to review exec, subprocess, and npm install usage safely.",
    ].join("\n");

    const result = scanSkillContent(content);
    expect(result.riskLevel).toBe("LOW");
    expect(result.passed).toBe(true);
  });

  it("scanSkillContent 对任意内容始终返回包含 riskLevel、passed 和非空 findings 的扫描结果", () => {
    fc.assert(
      fc.property(anySkillContentArb, (content) => {
        const result = scanSkillContent(content);

        // 结果包含 riskLevel
        expect(result.riskLevel).toBeDefined();
        expect(["LOW", "MEDIUM", "HIGH"]).toContain(result.riskLevel);

        // 结果包含 passed (boolean)
        expect(typeof result.passed).toBe("boolean");

        // findings 是非空数组
        expect(Array.isArray(result.findings)).toBe(true);
        expect(result.findings.length).toBeGreaterThan(0);

        // 每个 finding 包含 name 和 passed 字段
        for (const finding of result.findings) {
          expect(typeof finding.name).toBe("string");
          expect(finding.name.length).toBeGreaterThan(0);
          expect(typeof finding.passed).toBe("boolean");
        }
      }),
      { numRuns: 100 }
    );
  });

  it("riskLevel 与 findings 一致：HIGH 当且仅当存在恶意模式匹配", () => {
    fc.assert(
      fc.property(anySkillContentArb, (content) => {
        const result = scanSkillContent(content);

        // 恶意代码检测的 finding names（来自 lib/security.ts 的 MALICIOUS_PATTERNS + DEPENDENCY_PATTERNS）
        const maliciousNames = [
          "eval() 调用",
          "exec() 调用",
          "child_process 引用",
          "进程创建调用",
          "os.system() 调用",
          "subprocess 引用",
          "IP 地址直连",
          "动态 Function 构造",
          "动态 require",
          "动态 import",
          "运行时包安装",
        ];

        const sensitiveNames = [
          "文件系统访问",
          "环境变量访问",
          "凭证相关引用",
          "凭证存储访问",
        ];

        const hasMaliciousFinding = result.findings.some(
          (f) => maliciousNames.includes(f.name) && !f.passed
        );
        const hasSensitiveFinding = result.findings.some(
          (f) => sensitiveNames.includes(f.name) && !f.passed
        );

        // HIGH 当且仅当存在恶意模式匹配
        if (hasMaliciousFinding) {
          expect(result.riskLevel).toBe("HIGH");
          expect(result.passed).toBe(false);
        } else if (hasSensitiveFinding) {
          expect(result.riskLevel).toBe("MEDIUM");
          expect(result.passed).toBe(true);
        } else {
          expect(result.riskLevel).toBe("LOW");
          expect(result.passed).toBe(true);
        }
      }),
      { numRuns: 100 }
    );
  });
});
