import { prisma } from "@/lib/db";

const GITHUB_API = "https://api.github.com";
const RAW_BASE = "https://raw.githubusercontent.com";
// 缓存 7 天后允许重新拉取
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

function extractOwnerRepo(url: string): { owner: string; repo: string } | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/]+)/);
  return m ? { owner: m[1], repo: m[2] } : null;
}

async function fetchFileTree(owner: string, repo: string): Promise<FileNode[]> {
  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents`, {
    headers: { "User-Agent": "SkillsHub", Accept: "application/vnd.github.v3+json" },
  });
  if (!res.ok) return [];
  const items: GithubContent[] = await res.json();

  const nodes: FileNode[] = [];
  for (const item of items) {
    if (item.type === "dir") {
      // 只展开一层子目录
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

async function fetchSkillMd(owner: string, repo: string): Promise<string | null> {
  // 尝试常见路径
  const paths = ["SKILL.md", "skill.md"];
  for (const p of paths) {
    const res = await fetch(`${RAW_BASE}/${owner}/${repo}/main/${p}`);
    if (res.ok) return res.text();
    // 尝试 master 分支
    const res2 = await fetch(`${RAW_BASE}/${owner}/${repo}/master/${p}`);
    if (res2.ok) return res2.text();
  }
  return null;
}

/**
 * 获取 skill 内容详情，如果没有缓存则从 GitHub 拉取
 */
export async function getSkillContent(scrapedSkillId: string, githubUrl: string | null) {
  // 查缓存
  const cached = await prisma.skillContent.findUnique({
    where: { scrapedSkillId },
  });

  if (cached && Date.now() - cached.fetchedAt.getTime() < STALE_MS) {
    return {
      skillMdContent: cached.skillMdContent,
      fileTree: cached.fileTree as FileNode[] | null,
    };
  }

  // 没有缓存或已过期，从 GitHub 拉取
  if (!githubUrl) {
    return { skillMdContent: null, fileTree: null };
  }

  const parsed = extractOwnerRepo(githubUrl);
  if (!parsed) {
    return { skillMdContent: null, fileTree: null };
  }

  try {
    const [fileTree, skillMd] = await Promise.all([
      fetchFileTree(parsed.owner, parsed.repo),
      fetchSkillMd(parsed.owner, parsed.repo),
    ]);

    // 存储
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
