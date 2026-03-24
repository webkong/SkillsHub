// ─── SKILL.md 格式验证器 ─────────────────────────────

export interface ValidationError {
  line: number;
  field: string;
  message: string;
  suggestion?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

const VALID_AGENT_TYPES = ['CLAUDE', 'CODEX', 'GEMINI', 'COPILOT', 'CUSTOM'] as const;

const REQUIRED_FIELDS = ['name', 'version', 'description', 'author', 'category', 'supportedAgents'] as const;

const SEMVER_REGEX = /^\d+\.\d+\.\d+$/;

/**
 * 解析 YAML frontmatter，返回字段映射和每个字段所在行号
 */
function parseFrontmatter(content: string): {
  fields: Map<string, string>;
  fieldLines: Map<string, number>;
  frontmatterEnd: number;
  hasFrontmatter: boolean;
} {
  const lines = content.split('\n');
  const fields = new Map<string, string>();
  const fieldLines = new Map<string, number>();

  // 查找第一个 ---
  let startIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      startIdx = i;
      break;
    }
  }

  if (startIdx === -1) {
    return { fields, fieldLines, frontmatterEnd: -1, hasFrontmatter: false };
  }

  // 查找第二个 ---
  let endIdx = -1;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      endIdx = i;
      break;
    }
  }

  if (endIdx === -1) {
    return { fields, fieldLines, frontmatterEnd: -1, hasFrontmatter: false };
  }

  // 解析 key: value 对
  for (let i = startIdx + 1; i < endIdx; i++) {
    const line = lines[i];
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const key = line.substring(0, colonIdx).trim();
    const value = line.substring(colonIdx + 1).trim();

    if (key) {
      fields.set(key, value);
      fieldLines.set(key, i + 1); // 1-based 行号
    }
  }

  return { fields, fieldLines, frontmatterEnd: endIdx + 1, hasFrontmatter: true };
}

/**
 * 解析 supportedAgents 字段值（支持 YAML 数组格式）
 * 支持: [CLAUDE, CODEX] 或 CLAUDE, CODEX
 */
function parseAgentList(value: string): string[] {
  const cleaned = value.replace(/^\[/, '').replace(/\]$/, '');
  return cleaned
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * 验证 SKILL.md 内容格式
 */
export function validateSkillMd(content: string): ValidationResult {
  const errors: ValidationError[] = [];

  if (!content || !content.trim()) {
    errors.push({
      line: 1,
      field: 'content',
      message: 'SKILL.md 内容不能为空',
      suggestion: '请添加 YAML frontmatter（以 --- 开头和结尾）及正文内容',
    });
    return { valid: false, errors };
  }

  const { fields, fieldLines, hasFrontmatter, frontmatterEnd } = parseFrontmatter(content);

  // 检查 frontmatter 是否存在
  if (!hasFrontmatter) {
    errors.push({
      line: 1,
      field: 'frontmatter',
      message: '缺少 YAML frontmatter 区块',
      suggestion: '请在文件开头添加 --- 分隔的 frontmatter 区块，例如:\n---\nname: my-skill\nversion: 1.0.0\n---',
    });
    return { valid: false, errors };
  }

  // 检查必填字段
  for (const field of REQUIRED_FIELDS) {
    if (!fields.has(field)) {
      errors.push({
        line: frontmatterEnd,
        field,
        message: `缺少必填字段: ${field}`,
        suggestion: `请在 frontmatter 中添加 ${field} 字段`,
      });
    } else if (!fields.get(field)) {
      errors.push({
        line: fieldLines.get(field)!,
        field,
        message: `字段 ${field} 不能为空`,
        suggestion: `请为 ${field} 字段提供有效值`,
      });
    }
  }

  // 验证 name 格式（非空已在上面检查）
  const name = fields.get('name');
  if (name && !/^[a-zA-Z0-9_-]+$/.test(name)) {
    errors.push({
      line: fieldLines.get('name')!,
      field: 'name',
      message: 'name 只能包含字母、数字、连字符和下划线',
      suggestion: '例如: my-skill、skill_name、MySkill',
    });
  }

  // 验证 semver 版本格式
  const version = fields.get('version');
  if (version && !SEMVER_REGEX.test(version)) {
    errors.push({
      line: fieldLines.get('version')!,
      field: 'version',
      message: `版本号 "${version}" 不符合 semver 格式`,
      suggestion: '请使用 MAJOR.MINOR.PATCH 格式，例如: 1.0.0、2.1.3',
    });
  }

  // 验证 supportedAgents
  const agentsRaw = fields.get('supportedAgents');
  if (agentsRaw) {
    const agents = parseAgentList(agentsRaw);
    if (agents.length === 0) {
      errors.push({
        line: fieldLines.get('supportedAgents')!,
        field: 'supportedAgents',
        message: 'supportedAgents 至少需要包含一个 Agent 类型',
        suggestion: `可选值: ${VALID_AGENT_TYPES.join(', ')}`,
      });
    } else {
      for (const agent of agents) {
        if (!VALID_AGENT_TYPES.includes(agent as typeof VALID_AGENT_TYPES[number])) {
          errors.push({
            line: fieldLines.get('supportedAgents')!,
            field: 'supportedAgents',
            message: `无效的 Agent 类型: "${agent}"`,
            suggestion: `可选值: ${VALID_AGENT_TYPES.join(', ')}`,
          });
        }
      }
    }
  }

  // 检查 body 内容（frontmatter 之后）
  const lines = content.split('\n');
  const bodyLines = lines.slice(frontmatterEnd);
  const bodyContent = bodyLines.join('\n').trim();
  if (!bodyContent) {
    errors.push({
      line: frontmatterEnd + 1,
      field: 'body',
      message: '缺少正文内容',
      suggestion: '请在 frontmatter 之后添加 Skill 的详细描述和使用说明',
    });
  }

  return { valid: errors.length === 0, errors };
}
