import { prisma } from "@/lib/db";

const GITHUB_API = "https://api.github.com";
const RAW_BASE = "https://raw.githubusercontent.com";
const STALE_MS = 7 * 24 * 60 * 60 * 1000;
const EMPTY_RETRY_MS = 1 * 60 * 60 * 1000; // 空结果 1 小时后重试

interface FileNode {
  name: string;
  type: "file" | "dir";
  size?: number;
  children?: FileNode[];
}

interface GithubContent {
  name: string;
  type: "file" | "dir";
  size: number;
  path: string;
}

interface ParsedGithubUrl {
  owner: string;
  repo: string;
  subPath: string; // "" for root, "skills/tmux" for sub-directory
}

/**
 * 解析标准化后的 githubUrl
 *
 * 支持格式:
 *   https://github.com/owner/repo
 *   https://github.com/owner/repo/tree/main/path/to/skill
 */
function parseGithubUrl(url: string): ParsedGithubUrl | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/);
  if (!m) return null;

  const owner = m[1];
  const repo = m[2].replace(/\.git$/, "");

  const treePath = url.match(/\/tree\/(?:main|master)\/(.+)$/);
  const subPath = treePath ? treePath[1] : "";

  return { owner, repo, subPath };
}

async function fetchFileTree(owner: string, repo: string, subPath: string, token?: string): Promise<FileNode[]> {
  const contentsPath = subPath
    ? `${GITHUB_API}/repos/${owner}/${repo}/contents/${subPath}`
    : `${GITHUB_API}/repos/${owner}/${repo}/contents`;

  const headers: Record<string, string> = { "User-Agent": "SkillsHub", Accept: "application/vnd.github.v3+json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(contentsPath, { headers });
  if (!res.ok) return [];
  const items: GithubContent[] = await res.json();

  const nodes: FileNode[] = [];
  for (const item of items) {
    if (item.type === "dir") {
      const subRes = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${item.path}`, { headers });
      let children: FileNode[] = [];
      if (subRes.ok) {
        const subItems: GithubContent[] = await subRes.json();
        children = subItems.map((s) => ({ name: s.name, type: s.type, size: s.size }));
      }
      nodes.push({ name: item.name, type: "dir", children });
    } else {
      nodes.push({ name: item.name, type: "file", size: item.size });
    }
  }
  return nodes;
}

async function fetchSkillMd(owner: string, repo: string, subPath: string): Promise<string | null> {
  const base = subPath ? `${subPath}/` : "";
  const paths = [`${base}SKILL.md`, `${base}skill.md`];
  const branches = ["main", "master"];

  for (const p of paths) {
    for (const branch of branches) {
      const res = await fetch(`${RAW_BASE}/${owner}/${repo}/${branch}/${p}`);
      if (res.ok) return res.text();
    }
  }
  return null;
}

/**
 * 获取 skill 内容详情，如果没有缓存则从 GitHub 拉取
 */
export async function getSkillContent(scrapedSkillId: string, githubUrl: string | null) {
  const cached = await prisma.skillContent.findUnique({
    where: { scrapedSkillId },
  });

  if (cached && Date.now() - cached.fetchedAt.getTime() < STALE_MS) {
    // 空结果用更短的重试间隔
    const ttl = (!cached.skillMdContent && !cached.fileTree) ? EMPTY_RETRY_MS : STALE_MS;
    if (Date.now() - cached.fetchedAt.getTime() < ttl) {
      return {
        skillMdContent: cached.skillMdContent,
        fileTree: cached.fileTree as FileNode[] | null,
      };
    }
  }

  if (!githubUrl) {
    return { skillMdContent: null, fileTree: null };
  }

  const parsed = parseGithubUrl(githubUrl);
  if (!parsed) {
    return { skillMdContent: null, fileTree: null };
  }

  try {
    const [fileTree, skillMd] = await Promise.all([
      fetchFileTree(parsed.owner, parsed.repo, parsed.subPath),
      fetchSkillMd(parsed.owner, parsed.repo, parsed.subPath),
    ]);

    await prisma.skillContent.upsert({
      where: { scrapedSkillId },
      update: {
        skillMdContent: skillMd,
        fileTree: fileTree.length > 0 ? JSON.parse(JSON.stringify(fileTree)) : null,
        fetchedAt: new Date(),
      },
      create: {
        scrapedSkillId,
        skillMdContent: skillMd,
        fileTree: fileTree.length > 0 ? JSON.parse(JSON.stringify(fileTree)) : null,
      },
    });

    return { skillMdContent: skillMd, fileTree };
  } catch {
    return { skillMdContent: null, fileTree: null };
  }
}


/**
 * 强制刷新 SkillContent（供 github-sync 调用，带 token 避免 rate limit）
 */
export async function refreshSkillContent(
  scrapedSkillId: string,
  githubUrl: string,
  token?: string
): Promise<{ updated: boolean }> {
  const parsed = parseGithubUrl(githubUrl);
  if (!parsed) return { updated: false };

  try {
    const [fileTree, skillMd] = await Promise.all([
      fetchFileTree(parsed.owner, parsed.repo, parsed.subPath, token),
      fetchSkillMd(parsed.owner, parsed.repo, parsed.subPath),
    ]);

    // 只有拿到了内容才写入
    if (!skillMd && fileTree.length === 0) return { updated: false };

    await prisma.skillContent.upsert({
      where: { scrapedSkillId },
      update: {
        skillMdContent: skillMd,
        fileTree: fileTree.length > 0 ? JSON.parse(JSON.stringify(fileTree)) : undefined,
        fetchedAt: new Date(),
      },
      create: {
        scrapedSkillId,
        skillMdContent: skillMd,
        fileTree: fileTree.length > 0 ? JSON.parse(JSON.stringify(fileTree)) : undefined,
      },
    });

    return { updated: true };
  } catch {
    return { updated: false };
  }
}
