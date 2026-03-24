/**
 * Feature: skillshub, Property 11: SKILL_MD 验证 round-trip
 *
 * For any 合法的 SKILL_MD 内容，验证器应返回通过；
 * For any 不合法的 SKILL_MD 内容，验证器应返回非空的错误信息列表及修正建议。
 *
 * Validates: Requirements 6.1, 6.5, 7.3
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { validateSkillMd } from '@/lib/validators';

// --- Constants ---

const VALID_AGENTS = ['CLAUDE', 'CODEX', 'GEMINI', 'COPILOT', 'CUSTOM'] as const;

// --- Generators ---

/** 合法 name：字母数字连字符下划线 */
const validNameArb = fc.stringMatching(/^[a-z][a-z0-9_-]{0,19}$/);

/** 合法 semver */
const validSemverArb = fc
  .tuple(
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 0, max: 99 }),
  )
  .map(([major, minor, patch]) => `${major}.${minor}.${patch}`);

/** 非空纯文本字符串 */
const nonEmptyTextArb = fc
  .string({ minLength: 1, maxLength: 50 })
  .filter((s) => s.trim().length > 0 && !s.includes('---') && !s.includes(':'));

/** 合法 supportedAgents */
const validAgentsArb = fc
  .subarray([...VALID_AGENTS], { minLength: 1 })
  .map((agents) => `[${agents.join(', ')}]`);

/** 非空 body */
const bodyArb = fc
  .string({ minLength: 1, maxLength: 100 })
  .filter((s) => s.trim().length > 0);

/** 完整合法 SKILL_MD */
const validSkillMdArb = fc
  .tuple(validNameArb, validSemverArb, nonEmptyTextArb, nonEmptyTextArb, nonEmptyTextArb, validAgentsArb, bodyArb)
  .map(([name, version, description, author, category, agents, body]) =>
    [
      '---',
      `name: ${name}`,
      `version: ${version}`,
      `description: ${description}`,
      `author: ${author}`,
      `category: ${category}`,
      `supportedAgents: ${agents}`,
      '---',
      '',
      body,
    ].join('\n'),
  );

// --- Invalid generators ---

/** 缺少 frontmatter */
const noFrontmatterArb = bodyArb.map((body) => `# Title\n\n${body}`);

/** 缺少必填字段 */
const missingFieldsArb = fc
  .tuple(
    validNameArb, validSemverArb, nonEmptyTextArb, nonEmptyTextArb, nonEmptyTextArb,
    validAgentsArb, bodyArb,
    fc.subarray(['name', 'version', 'description', 'author', 'category', 'supportedAgents'], { minLength: 1 }),
  )
  .map(([name, version, description, author, category, agents, body, fieldsToRemove]) => {
    const all: Record<string, string> = {
      name, version, description, author, category, supportedAgents: agents,
    };
    for (const f of fieldsToRemove) delete all[f];
    const lines = Object.entries(all).map(([k, v]) => `${k}: ${v}`);
    return ['---', ...lines, '---', '', body].join('\n');
  });

/** 无效 semver */
const badSemverArb = fc
  .tuple(
    validNameArb,
    fc.constantFrom('abc', '1.0', '1', 'v1.0.0', '1.0.0.0', 'latest'),
    nonEmptyTextArb, nonEmptyTextArb, nonEmptyTextArb, validAgentsArb, bodyArb,
  )
  .map(([name, version, desc, author, cat, agents, body]) =>
    ['---', `name: ${name}`, `version: ${version}`, `description: ${desc}`, `author: ${author}`, `category: ${cat}`, `supportedAgents: ${agents}`, '---', '', body].join('\n'),
  );

/** 无效 Agent 类型 */
const badAgentArb = fc
  .tuple(
    validNameArb, validSemverArb, nonEmptyTextArb, nonEmptyTextArb, nonEmptyTextArb,
    fc.constantFrom('[INVALID]', '[FOO, BAR]', '[claude]', '[GPT4]', '[BARD]'),
    bodyArb,
  )
  .map(([name, version, desc, author, cat, agents, body]) =>
    ['---', `name: ${name}`, `version: ${version}`, `description: ${desc}`, `author: ${author}`, `category: ${cat}`, `supportedAgents: ${agents}`, '---', '', body].join('\n'),
  );

/** 缺少 body */
const noBodyArb = fc
  .tuple(validNameArb, validSemverArb, nonEmptyTextArb, nonEmptyTextArb, nonEmptyTextArb, validAgentsArb)
  .map(([name, version, desc, author, cat, agents]) =>
    ['---', `name: ${name}`, `version: ${version}`, `description: ${desc}`, `author: ${author}`, `category: ${cat}`, `supportedAgents: ${agents}`, '---'].join('\n'),
  );

/** 空内容 */
const emptyContentArb = fc.constantFrom('', '   ', '\n\n');

/** 组合所有无效策略 */
const invalidSkillMdArb = fc.oneof(
  noFrontmatterArb,
  missingFieldsArb,
  badSemverArb,
  badAgentArb,
  noBodyArb,
  emptyContentArb,
);

// --- Tests ---

describe('Feature: skillshub, Property 11: SKILL_MD 验证 round-trip', () => {
  it('合法的 SKILL_MD 内容应通过验证，返回 valid: true 且 errors 为空', () => {
    fc.assert(
      fc.property(validSkillMdArb, (content) => {
        const result = validateSkillMd(content);
        expect(result.valid).toBe(true);
        expect(result.errors).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });

  it('不合法的 SKILL_MD 内容应返回 valid: false，且每个错误包含修正建议', () => {
    fc.assert(
      fc.property(invalidSkillMdArb, (content) => {
        const result = validateSkillMd(content);
        expect(result.valid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);

        for (const error of result.errors) {
          expect(error.suggestion).toBeDefined();
          expect(typeof error.suggestion).toBe('string');
          expect(error.suggestion!.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
