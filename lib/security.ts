import { prisma } from "@/lib/db";
import type { RiskLevel } from "@prisma/client";

// ─── 安全扫描模块 ─────────────────────────────────────

export interface SecurityFinding {
  name: string;
  passed: boolean;
  detail?: string;
}

export interface ScanResult {
  riskLevel: RiskLevel;
  passed: boolean;
  findings: SecurityFinding[];
}

// ─── 恶意代码检测模式 ─────────────────────────────────

const MALICIOUS_PATTERNS: Array<{ pattern: RegExp; name: string; detail: string }> = [
  {
    pattern: /\beval\s*\(/i,
    name: "eval() 调用",
    detail: "检测到 eval() 调用，可能执行任意代码",
  },
  {
    pattern: /\bexec\s*\(/i,
    name: "exec() 调用",
    detail: "检测到 exec() 调用，可能执行系统命令",
  },
  {
    pattern: /\bchild_process\b/i,
    name: "child_process 引用",
    detail: "检测到 child_process 模块引用，可能执行系统命令",
  },
  {
    pattern: /\bspawn\s*\(|\.exec\s*\(/i,
    name: "进程创建调用",
    detail: "检测到进程创建调用（spawn/exec），可能执行外部程序",
  },
  {
    pattern: /\bos\.system\s*\(/i,
    name: "os.system() 调用",
    detail: "检测到 os.system() 调用，可能执行系统命令",
  },
  {
    pattern: /\bsubprocess\b/i,
    name: "subprocess 引用",
    detail: "检测到 subprocess 模块引用，可能执行系统命令",
  },
  {
    pattern: /https?:\/\/(?:\d{1,3}\.){3}\d{1,3}/i,
    name: "IP 地址直连",
    detail: "检测到直接连接 IP 地址的网络请求，可能为恶意通信",
  },
  {
    pattern: /\bFunction\s*\(\s*['"]/i,
    name: "动态 Function 构造",
    detail: "检测到 new Function() 动态代码构造，可能执行任意代码",
  },
];

// ─── 敏感权限检测模式 ─────────────────────────────────

const SENSITIVE_PERMISSION_PATTERNS: Array<{ pattern: RegExp; name: string; detail: string }> = [
  {
    pattern: /\bfs\b.*\b(readFile|writeFile|readdir|unlink|rmdir|mkdir)\b/i,
    name: "文件系统访问",
    detail: "检测到文件系统读写操作，请确认是否必要",
  },
  {
    pattern: /\bprocess\.env\b/i,
    name: "环境变量访问",
    detail: "检测到环境变量访问，可能读取敏感配置",
  },
  {
    pattern: /\b(API_KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL)\b/i,
    name: "凭证相关引用",
    detail: "检测到凭证相关关键词，请确认未硬编码敏感信息",
  },
  {
    pattern: /\b(keychain|credential.?store|ssh.?key)\b/i,
    name: "凭证存储访问",
    detail: "检测到凭证存储访问，可能读取用户凭证",
  },
];

// ─── 依赖安全检测模式 ─────────────────────────────────

const DEPENDENCY_PATTERNS: Array<{ pattern: RegExp; name: string; detail: string }> = [
  {
    pattern: /\brequire\s*\(\s*['"][^'"]*['"].*\+/i,
    name: "动态 require",
    detail: "检测到动态 require 路径拼接，可能加载恶意模块",
  },
  {
    pattern: /\bimport\s*\(.*\+/i,
    name: "动态 import",
    detail: "检测到动态 import 路径拼接，可能加载恶意模块",
  },
  {
    pattern: /\b(npm|npx|pnpm|yarn)\s+(install|exec|run)\b/i,
    name: "运行时包安装",
    detail: "检测到运行时包安装命令，可能引入不安全依赖",
  },
];

/**
 * 从 markdown 内容中提取代码块（仅扫描代码块内的内容）
 * 排除普通文本和注释中的误报
 */
function extractCodeBlocks(content: string): string {
  const codeBlockRegex = /```[\s\S]*?```/g;
  const inlineCodeRegex = /`[^`]+`/g;
  const blocks: string[] = [];

  let match;
  while ((match = codeBlockRegex.exec(content)) !== null) {
    blocks.push(match[0]);
  }
  while ((match = inlineCodeRegex.exec(content)) !== null) {
    blocks.push(match[0]);
  }

  return blocks.length > 0 ? blocks.join("\n") : content;
}

/**
 * 扫描 SKILL.md 内容，返回安全扫描结果
 */
export function scanSkillContent(content: string): ScanResult {
  const findings: SecurityFinding[] = [];
  const codeContent = extractCodeBlocks(content);

  // 1. 恶意代码检测
  let hasMalicious = false;
  for (const { pattern, name, detail } of MALICIOUS_PATTERNS) {
    const matched = pattern.test(codeContent);
    if (matched) hasMalicious = true;
    findings.push({ name, passed: !matched, detail: matched ? detail : undefined });
  }

  // 2. 敏感权限检查
  let hasSensitivePermission = false;
  for (const { pattern, name, detail } of SENSITIVE_PERMISSION_PATTERNS) {
    const matched = pattern.test(codeContent);
    if (matched) hasSensitivePermission = true;
    findings.push({ name, passed: !matched, detail: matched ? detail : undefined });
  }

  // 3. 依赖安全检查
  for (const { pattern, name, detail } of DEPENDENCY_PATTERNS) {
    const matched = pattern.test(codeContent);
    if (matched) hasMalicious = true;
    findings.push({ name, passed: !matched, detail: matched ? detail : undefined });
  }

  // 风险等级判定
  let riskLevel: RiskLevel;
  if (hasMalicious) {
    riskLevel = "HIGH";
  } else if (hasSensitivePermission) {
    riskLevel = "MEDIUM";
  } else {
    riskLevel = "LOW";
  }

  const passed = riskLevel !== "HIGH";

  return { riskLevel, passed, findings };
}

/**
 * 执行完整安全扫描：扫描内容 → 创建 SecurityReport → 高风险阻止发布
 */
export async function performSecurityScan(
  skillId: string,
  versionId: string,
  content: string
): Promise<ScanResult> {
  const result = scanSkillContent(content);

  // 创建 SecurityReport 记录
  await prisma.securityReport.create({
    data: {
      skillId,
      versionId,
      riskLevel: result.riskLevel,
      passed: result.passed,
      findings: result.findings as unknown as import("@prisma/client").Prisma.InputJsonValue,
    },
  });

  // 高风险时阻止发布
  if (result.riskLevel === "HIGH") {
    await prisma.skill.update({
      where: { id: skillId },
      data: { isPublished: false },
    });
  }

  return result;
}
