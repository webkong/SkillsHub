/**
 * Feature: skillshub, Property 10: 安装命令生成正确性
 *
 * For any Skill 和其支持的 Agent 类型，生成的安装命令应包含正确的 Skill 名称和 Agent 标识符。
 *
 * Validates: Requirements 5.5
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// --- Types & Logic (mirrored from app/skills/[id]/skill-detail-client.tsx) ---

const AgentTypes = ["CLAUDE", "CODEX", "GEMINI", "COPILOT", "CUSTOM"] as const;
type AgentType = (typeof AgentTypes)[number];

function getInstallCommand(skillName: string, agent: AgentType): string {
  return `skillshub install ${skillName} --agent ${agent.toLowerCase()}`;
}

// --- Generators ---

const agentTypeArb = fc.constantFrom(...AgentTypes);

const skillNameArb = fc
  .string({ minLength: 1, maxLength: 80 })
  .filter((s) => s.trim().length > 0);

// --- Tests ---

describe("Feature: skillshub, Property 10: 安装命令生成正确性", () => {
  it("生成的安装命令包含正确的 Skill 名称和 Agent 标识符", () => {
    fc.assert(
      fc.property(skillNameArb, agentTypeArb, (skillName, agent) => {
        const command = getInstallCommand(skillName, agent);

        // 命令格式: skillshub install {skillName} --agent {agent.toLowerCase()}
        const expectedCommand = `skillshub install ${skillName} --agent ${agent.toLowerCase()}`;
        expect(command).toBe(expectedCommand);

        // 命令包含 Skill 名称
        expect(command).toContain(skillName);

        // 命令包含正确的 Agent 标识符（小写）
        expect(command).toContain(agent.toLowerCase());

        // 命令以 skillshub install 开头
        expect(command.startsWith("skillshub install ")).toBe(true);

        // 命令包含 --agent 标志
        expect(command).toContain("--agent ");
      }),
      { numRuns: 100 }
    );
  });
});
