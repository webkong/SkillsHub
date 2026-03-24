/**
 * Feature: skillshub, Property 9: Skill 详情数据完整性
 *
 * For any 已发布的 Skill，其详情数据应包含：名称、版本号、作者、描述、使用示例、
 * 安装命令、下载量、平均评分、评分人数、最近更新日期、安全扫描结果、依赖说明和支持的 Agent 类型列表。
 *
 * Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.6, 12.3
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// --- Enums ---

const AgentTypes = ["CLAUDE", "CODEX", "GEMINI", "COPILOT", "CUSTOM"] as const;
type AgentType = (typeof AgentTypes)[number];

const RiskLevels = ["LOW", "MEDIUM", "HIGH"] as const;
type RiskLevel = (typeof RiskLevels)[number];

// --- buildSkillDetail: mirrors the data transformation in app/skills/[id]/page.tsx ---

interface SkillDbRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  content: string;
  downloads: number;
  ratingAvg: number;
  ratingCount: number;
  supportedAgents: AgentType[];
  dependencies: { runtime?: string; apiKeys?: string[] } | null;
  isPublished: boolean;
  updatedAt: Date;
  author: { name: string | null; email: string };
  versions: Array<{
    id: string;
    version: string;
    changelog: string | null;
    createdAt: Date;
  }>;
  securityReports: Array<{
    id: string;
    riskLevel: RiskLevel;
    passed: boolean;
    findings: Array<{ name: string; passed: boolean }>;
    createdAt: Date;
  }>;
}

interface SkillDetail {
  name: string;
  version: string;
  author: string;
  description: string;
  content: string;
  installCommand: string;
  downloads: number;
  ratingAvg: number;
  ratingCount: number;
  updatedAt: Date;
  securityReport: {
    riskLevel: RiskLevel;
    passed: boolean;
    findings: Array<{ name: string; passed: boolean }>;
  } | null;
  dependencies: { runtime?: string; apiKeys?: string[] } | null;
  supportedAgents: AgentType[];
}

function buildSkillDetail(skill: SkillDbRecord): SkillDetail {
  const authorName = skill.author.name || skill.author.email || "unknown";
  const latestVersion = skill.versions[0];
  const versionLabel = latestVersion?.version ?? "1.0.0";
  const securityReport = skill.securityReports[0] ?? null;

  return {
    name: skill.name,
    version: versionLabel,
    author: authorName,
    description: skill.description,
    content: skill.content,
    installCommand: `skillshub install ${skill.name} --agent ${(skill.supportedAgents[0] ?? "CLAUDE").toLowerCase()}`,
    downloads: skill.downloads,
    ratingAvg: skill.ratingAvg,
    ratingCount: skill.ratingCount,
    updatedAt: skill.updatedAt,
    securityReport: securityReport
      ? {
          riskLevel: securityReport.riskLevel,
          passed: securityReport.passed,
          findings: securityReport.findings,
        }
      : null,
    dependencies: skill.dependencies,
    supportedAgents: skill.supportedAgents,
  };
}

// --- Generators ---

const agentTypeArb = fc.constantFrom(...AgentTypes);
const riskLevelArb = fc.constantFrom(...RiskLevels);

const findingArb = fc.record({
  name: fc.string({ minLength: 1, maxLength: 50 }),
  passed: fc.boolean(),
});

const securityReportArb = fc.record({
  id: fc.uuid(),
  riskLevel: riskLevelArb,
  passed: fc.boolean(),
  findings: fc.array(findingArb, { minLength: 1, maxLength: 5 }),
  createdAt: fc.date({ min: new Date("2020-01-01"), max: new Date("2025-12-31") }),
});

const versionArb = fc.record({
  id: fc.uuid(),
  version: fc.tuple(
    fc.nat({ max: 20 }),
    fc.nat({ max: 20 }),
    fc.nat({ max: 20 })
  ).map(([a, b, c]) => `${a}.${b}.${c}`),
  changelog: fc.option(fc.string({ minLength: 1, maxLength: 100 }), { nil: null }),
  createdAt: fc.date({ min: new Date("2020-01-01"), max: new Date("2025-12-31") }),
});

const dependenciesArb = fc.record({
  runtime: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
  apiKeys: fc.option(
    fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 1, maxLength: 3 }),
    { nil: undefined }
  ),
});

const publishedSkillArb = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 60 }).filter((s) => s.trim().length > 0),
  slug: fc.string({ minLength: 1, maxLength: 60 }),
  description: fc.string({ minLength: 1, maxLength: 300 }).filter((s) => s.trim().length > 0),
  content: fc.string({ minLength: 1, maxLength: 500 }).filter((s) => s.trim().length > 0),
  downloads: fc.nat({ max: 100000 }),
  ratingAvg: fc.double({ min: 0, max: 5, noNaN: true }),
  ratingCount: fc.nat({ max: 10000 }),
  supportedAgents: fc.array(agentTypeArb, { minLength: 1, maxLength: 5 }),
  dependencies: dependenciesArb,
  isPublished: fc.constant(true),
  updatedAt: fc.date({ min: new Date("2020-01-01"), max: new Date("2025-12-31") }).filter((d) => !isNaN(d.getTime())),
  author: fc.record({
    name: fc.option(fc.string({ minLength: 1, maxLength: 30 }), { nil: null }),
    email: fc.emailAddress(),
  }),
  versions: fc.array(versionArb, { minLength: 1, maxLength: 10 }),
  securityReports: fc.array(securityReportArb, { minLength: 1, maxLength: 3 }),
});

// --- Tests ---

describe("Feature: skillshub, Property 9: Skill 详情数据完整性", () => {
  it("已发布 Skill 的详情数据包含所有必需字段且非空", () => {
    fc.assert(
      fc.property(publishedSkillArb, (skill) => {
        const detail = buildSkillDetail(skill);

        // 名称：非空字符串
        expect(typeof detail.name).toBe("string");
        expect(detail.name.length).toBeGreaterThan(0);

        // 版本号：非空字符串，semver 格式
        expect(typeof detail.version).toBe("string");
        expect(detail.version.length).toBeGreaterThan(0);
        expect(detail.version).toMatch(/^\d+\.\d+\.\d+$/);

        // 作者：非空字符串
        expect(typeof detail.author).toBe("string");
        expect(detail.author.length).toBeGreaterThan(0);

        // 描述：非空字符串
        expect(typeof detail.description).toBe("string");
        expect(detail.description.length).toBeGreaterThan(0);

        // 使用示例（content）：非空字符串
        expect(typeof detail.content).toBe("string");
        expect(detail.content.length).toBeGreaterThan(0);

        // 安装命令：非空字符串，包含 skill 名称
        expect(typeof detail.installCommand).toBe("string");
        expect(detail.installCommand.length).toBeGreaterThan(0);
        expect(detail.installCommand).toContain(detail.name);

        // 下载量：非负数
        expect(typeof detail.downloads).toBe("number");
        expect(detail.downloads).toBeGreaterThanOrEqual(0);

        // 平均评分：0-5 之间
        expect(typeof detail.ratingAvg).toBe("number");
        expect(detail.ratingAvg).toBeGreaterThanOrEqual(0);
        expect(detail.ratingAvg).toBeLessThanOrEqual(5);

        // 评分人数：非负数
        expect(typeof detail.ratingCount).toBe("number");
        expect(detail.ratingCount).toBeGreaterThanOrEqual(0);

        // 最近更新日期：有效 Date
        expect(detail.updatedAt).toBeInstanceOf(Date);
        expect(detail.updatedAt.getTime()).not.toBeNaN();

        // 安全扫描结果：非空，包含 riskLevel、passed、findings
        expect(detail.securityReport).not.toBeNull();
        expect(RiskLevels).toContain(detail.securityReport!.riskLevel);
        expect(typeof detail.securityReport!.passed).toBe("boolean");
        expect(Array.isArray(detail.securityReport!.findings)).toBe(true);

        // 依赖说明：存在
        expect(detail.dependencies).toBeDefined();

        // 支持的 Agent 类型列表：非空数组，每项为有效 AgentType
        expect(Array.isArray(detail.supportedAgents)).toBe(true);
        expect(detail.supportedAgents.length).toBeGreaterThan(0);
        for (const agent of detail.supportedAgents) {
          expect(AgentTypes).toContain(agent);
        }
      }),
      { numRuns: 100 }
    );
  });
});
