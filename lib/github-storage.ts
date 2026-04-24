export interface GitHubUploadResult {
  htmlUrl: string;
  downloadUrl: string;
  path: string;
}

interface GitHubConfig {
  repo: string;
  branch: string;
  basePath: string;
  token: string;
}

function getGitHubConfig(): GitHubConfig {
  const repo = process.env.GITHUB_SKILL_UPLOAD_REPO || process.env.GITHUB_UPLOAD_REPO;
  const token = process.env.GITHUB_SKILL_UPLOAD_TOKEN || process.env.GITHUB_UPLOAD_TOKEN || process.env.GITHUB_TOKEN;

  if (!repo || !/^[^/\s]+\/[^/\s]+$/.test(repo)) {
    throw new Error("缺少 GITHUB_SKILL_UPLOAD_REPO（格式: owner/repo）");
  }
  if (!token) {
    throw new Error("缺少 GITHUB_SKILL_UPLOAD_TOKEN 或 GITHUB_TOKEN");
  }

  return {
    repo,
    token,
    branch: process.env.GITHUB_SKILL_UPLOAD_BRANCH || "main",
    basePath: (process.env.GITHUB_SKILL_UPLOAD_BASE_PATH || "skills").replace(/^\/|\/$/g, ""),
  };
}

function safePathSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "skill";
}

async function githubRequest<T>(url: string, init: RequestInit, token: string): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers || {}),
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = typeof payload?.message === "string" ? payload.message : "GitHub API 请求失败";
    throw new Error(message);
  }

  return payload as T;
}

export async function uploadSkillZipToGitHub(params: {
  skillSlug: string;
  version: string;
  fileName: string;
  content: Buffer;
}): Promise<GitHubUploadResult> {
  const config = getGitHubConfig();
  const [owner, repoName] = config.repo.split("/");
  const repoApiUrl = `https://api.github.com/repos/${owner}/${repoName}`;

  const repo = await githubRequest<{ private: boolean }>(repoApiUrl, { method: "GET" }, config.token);
  if (repo.private) {
    throw new Error("配置的 GitHub 仓库不是公开仓库");
  }

  const skillSlug = safePathSegment(params.skillSlug);
  const version = safePathSegment(params.version);
  const fileName = safePathSegment(params.fileName.replace(/\.zip$/i, "")) + ".zip";
  const path = [config.basePath, skillSlug, version, fileName].filter(Boolean).join("/");
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const contentApiUrl = `${repoApiUrl}/contents/${encodedPath}`;

  const existing = await fetch(`${contentApiUrl}?ref=${encodeURIComponent(config.branch)}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${config.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  const existingPayload = await existing.json().catch(() => ({}));
  const existingSha = existing.ok && typeof existingPayload?.sha === "string" ? existingPayload.sha : undefined;

  const uploaded = await githubRequest<{
    content: { html_url: string; download_url: string | null; path: string };
  }>(
    contentApiUrl,
    {
      method: "PUT",
      body: JSON.stringify({
        message: `Upload ${skillSlug} ${params.version} package`,
        branch: config.branch,
        content: params.content.toString("base64"),
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    },
    config.token
  );

  return {
    htmlUrl: uploaded.content.html_url,
    downloadUrl: uploaded.content.download_url || uploaded.content.html_url,
    path: uploaded.content.path,
  };
}
