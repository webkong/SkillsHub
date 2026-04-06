import { prisma } from "@/lib/db";

const GITHUB_API = "https://api.github.com";
const RAW_BASE = "https://raw.githubusercontent.com";
const STALE_MS = 7 * 24 * 60 * 60 * 1000;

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

async function fetchFileTree(owner: string, repo: string, subPath: string): Promise<FileNode[]> {
  const contentsPath = subPath
    ? `${GITHUB_API}/repos/${owner}/${repo}/contents/${subPath}`
    : `${GITHUB_API}/repos/${owner}/${repo}/contents`;

  const res = await fetch(contentsPath, {
    headers: { "User-Agent": "SkillsHub", Accept: "application/vnd.github.v3+json" },
  });
  if (!res.ok) return [];
  const items: GithubContent[] = await res.json();

  const nodes: FileNode[] = [];
  for (const item of items) {
    if (item.type === "dir") {
      const subRes = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${item.path}`, {
        headers: { "User-Agent": "SkillsHub", Accept: "application/vnd.github.v3+json" },
      });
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
    return {
      skillMdContent: cached.skillMdContent,
      fileTree: cached.fileTree as FileNode[] | null,
    };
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
