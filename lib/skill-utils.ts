/**
 * Skill 相关公共工具函数
 */

/**
 * 解析 frontmatter 中的字段
 */
export function parseFrontmatterFields(content: string): Record<string, string> {
  const lines = content.split("\n");
  let startIdx = -1;
  let endIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      if (startIdx === -1) {
        startIdx = i;
      } else {
        endIdx = i;
        break;
      }
    }
  }

  const fields: Record<string, string> = {};
  if (startIdx === -1 || endIdx === -1) return fields;

  for (let i = startIdx + 1; i < endIdx; i++) {
    const line = lines[i];
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const key = line.substring(0, colonIdx).trim();
    const value = line.substring(colonIdx + 1).trim();
    if (key) fields[key] = value;
  }

  return fields;
}

/**
 * 解析 supportedAgents 字段（支持 YAML 数组格式）
 */
export function parseAgentList(value: string): string[] {
  const cleaned = value.replace(/^\[/, "").replace(/\]$/, "");
  return cleaned
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * 从 name 生成 slug
 */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-|-$/g, "");
}
