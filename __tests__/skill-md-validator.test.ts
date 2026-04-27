import { describe, it, expect } from 'vitest';
import { validateSkillMd } from '@/lib/validators';

describe('validateSkillMd', () => {
  const validContent = [
    '---',
    'name: my-skill',
    'version: 1.0.0',
    'description: A test skill',
    'author: test-author',
    'category: coding',
    'supportedAgents: [CLAUDE, CODEX]',
    '---',
    '',
    '# My Skill',
    '',
    'This is a test skill.',
  ].join('\n');

  it('合法内容应通过验证', () => {
    const result = validateSkillMd(validContent);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('空内容应返回错误', () => {
    const result = validateSkillMd('');
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].field).toBe('content');
  });

  it('缺少 frontmatter 应返回错误', () => {
    const result = validateSkillMd('# Just a title\nSome content');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'frontmatter')).toBe(true);
  });

  it('缺少必填字段应返回对应错误', () => {
    const content = '---\nname: test\n---\n\nBody content';
    const result = validateSkillMd(content);
    expect(result.valid).toBe(false);
    const missingFields = result.errors
      .filter((e) => e.message.startsWith('缺少必填字段'))
      .map((e) => e.field);
    expect(missingFields).toContain('version');
    expect(missingFields).toContain('description');
    expect(missingFields).toContain('author');
    expect(missingFields).toContain('category');
    expect(missingFields).not.toContain('supportedAgents');
  });

  it('缺少 supportedAgents 时应按通用 Skill 通过验证', () => {
    const content = validContent.replace('\nsupportedAgents: [CLAUDE, CODEX]', '');
    const result = validateSkillMd(content);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('无效 semver 版本应返回错误', () => {
    const content = validContent.replace('version: 1.0.0', 'version: abc');
    const result = validateSkillMd(content);
    expect(result.valid).toBe(false);
    const versionError = result.errors.find((e) => e.field === 'version');
    expect(versionError).toBeDefined();
    expect(versionError!.message).toContain('semver');
    expect(versionError!.suggestion).toContain('MAJOR.MINOR.PATCH');
  });

  it('无效 Agent 类型应返回错误', () => {
    const content = validContent.replace('[CLAUDE, CODEX]', '[CLAUDE, INVALID_AGENT]');
    const result = validateSkillMd(content);
    expect(result.valid).toBe(false);
    const agentError = result.errors.find(
      (e) => e.field === 'supportedAgents' && e.message.includes('INVALID_AGENT')
    );
    expect(agentError).toBeDefined();
  });

  it('所有合法 Agent 类型应通过验证', () => {
    const content = validContent.replace(
      '[CLAUDE, CODEX]',
      '[CLAUDE, CODEX, GEMINI, COPILOT, CUSTOM]'
    );
    const result = validateSkillMd(content);
    expect(result.valid).toBe(true);
  });

  it('缺少正文内容应返回警告', () => {
    const content = '---\nname: my-skill\nversion: 1.0.0\ndescription: A test\nauthor: test\ncategory: coding\nsupportedAgents: [CLAUDE]\n---';
    const result = validateSkillMd(content);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'body')).toBe(true);
  });

  it('空字段值应返回错误', () => {
    const content = validContent.replace('description: A test skill', 'description:');
    const result = validateSkillMd(content);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'description' && e.message.includes('不能为空'))).toBe(true);
  });

  it('name 含特殊字符应返回错误', () => {
    const content = validContent.replace('name: my-skill', 'name: my skill!');
    const result = validateSkillMd(content);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'name' && e.message.includes('字母'))).toBe(true);
  });

  it('错误应包含正确的行号', () => {
    const content = '---\nname: my-skill\nversion: bad\n---\n\nBody';
    const result = validateSkillMd(content);
    const versionError = result.errors.find((e) => e.field === 'version');
    expect(versionError).toBeDefined();
    expect(versionError!.line).toBe(3); // version 在第3行
  });

  it('不带方括号的 Agent 列表也应正确解析', () => {
    const content = validContent.replace('[CLAUDE, CODEX]', 'CLAUDE, GEMINI');
    const result = validateSkillMd(content);
    expect(result.valid).toBe(true);
  });

  it('未闭合的 frontmatter 应返回错误', () => {
    const content = '---\nname: test\nversion: 1.0.0\n';
    const result = validateSkillMd(content);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === 'frontmatter')).toBe(true);
  });
});
