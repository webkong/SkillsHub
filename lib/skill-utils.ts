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

export function upsertFrontmatterFields(content: string, updates: Record<string, string>): string {
  const lines = content.split("\n");
  const markerIndexes: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === "---") markerIndexes.push(i);
    if (markerIndexes.length === 2) break;
  }

  const entries = Object.entries(updates).filter(([, value]) => value.trim());
  if (entries.length === 0) return content;

  if (markerIndexes.length < 2) {
    const frontmatter = [
      "---",
      ...entries.map(([key, value]) => `${key}: ${value}`),
      "---",
      "",
    ];
    return `${frontmatter.join("\n")}${content}`;
  }

  const [start, end] = markerIndexes;
  const existing = new Set<string>();
  const nextLines = [...lines];

  for (let i = start + 1; i < end; i++) {
    const colonIdx = nextLines[i].indexOf(":");
    if (colonIdx === -1) continue;
    const key = nextLines[i].slice(0, colonIdx).trim();
    const value = updates[key];
    if (value?.trim()) {
      nextLines[i] = `${key}: ${value}`;
      existing.add(key);
    }
  }

  const missing = entries
    .filter(([key]) => !existing.has(key))
    .map(([key, value]) => `${key}: ${value}`);

  nextLines.splice(end, 0, ...missing);
  return nextLines.join("\n");
}
