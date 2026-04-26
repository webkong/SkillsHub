import crypto from "crypto";

export type SkillPackageStorageProvider = "github" | "s3";

export interface SkillPackageUploadResult {
  provider: SkillPackageStorageProvider;
  packageUrl: string;
  downloadUrl: string;
  htmlUrl?: string;
  path: string;
}

export interface SkillPackageDownloadResult {
  provider: SkillPackageStorageProvider | "url";
  packageUrl: string;
  downloadUrl: string;
  expiresAt?: string;
}

interface GitHubConfig {
  repo: string;
  branch: string;
  basePath: string;
  token?: string;
}

interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  basePath: string;
  publicBaseUrl?: string;
  forcePathStyle: boolean;
  presignExpiresSeconds: number;
}

interface GitHubPackageRef {
  owner: string;
  repo: string;
  branch: string;
  path: string;
}

interface S3PackageRef {
  bucket: string;
  key: string;
}

function storageProvider(): SkillPackageStorageProvider {
  const provider = (process.env.SKILL_PACKAGE_STORAGE_PROVIDER || "github").toLowerCase();
  if (provider !== "github" && provider !== "s3") {
    throw new Error("SKILL_PACKAGE_STORAGE_PROVIDER 仅支持 github 或 s3");
  }
  return provider;
}

function getGitHubConfig(): GitHubConfig {
  const repo = process.env.GITHUB_SKILL_UPLOAD_REPO || process.env.GITHUB_UPLOAD_REPO;
  const token = process.env.GITHUB_SKILL_UPLOAD_TOKEN || process.env.GITHUB_UPLOAD_TOKEN || process.env.GITHUB_TOKEN;

  if (!repo || !/^[^/\s]+\/[^/\s]+$/.test(repo)) {
    throw new Error("缺少 GITHUB_SKILL_UPLOAD_REPO（格式: owner/repo）");
  }

  return {
    repo,
    token,
    branch: process.env.GITHUB_SKILL_UPLOAD_BRANCH || "main",
    basePath: (process.env.GITHUB_SKILL_UPLOAD_BASE_PATH || "skills").replace(/^\/|\/$/g, ""),
  };
}

function getS3Config(): S3Config {
  const endpoint = process.env.S3_ENDPOINT || process.env.MINIO_ENDPOINT;
  const bucket = process.env.S3_BUCKET || process.env.MINIO_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID || process.env.MINIO_ACCESS_KEY;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY || process.env.MINIO_SECRET_KEY;

  if (!endpoint) throw new Error("缺少 S3_ENDPOINT 或 MINIO_ENDPOINT");
  if (!bucket) throw new Error("缺少 S3_BUCKET 或 MINIO_BUCKET");
  if (!accessKeyId) throw new Error("缺少 S3_ACCESS_KEY_ID 或 MINIO_ACCESS_KEY");
  if (!secretAccessKey) throw new Error("缺少 S3_SECRET_ACCESS_KEY 或 MINIO_SECRET_KEY");

  return {
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    region: process.env.S3_REGION || "us-east-1",
    basePath: (process.env.S3_BASE_PATH || process.env.MINIO_BASE_PATH || "skills").replace(/^\/|\/$/g, ""),
    publicBaseUrl: (process.env.S3_PUBLIC_BASE_URL || process.env.MINIO_PUBLIC_BASE_URL || "").replace(/\/+$/g, "") || undefined,
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE || "true").toLowerCase() !== "false",
    presignExpiresSeconds: Number(process.env.S3_PRESIGN_EXPIRES_SECONDS || 900),
  };
}

function safePathSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "skill";
}

function buildPackagePath(basePath: string, skillSlug: string, version: string, fileName: string): string {
  return [
    basePath,
    safePathSegment(skillSlug),
    safePathSegment(version),
    safePathSegment(fileName.replace(/\.zip$/i, "")) + ".zip",
  ].filter(Boolean).join("/");
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function encodeStorageRef(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodeStorageRef(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function absoluteUrl(path: string, requestUrl?: string): string {
  if (!requestUrl) return path;
  return new URL(path, requestUrl).toString();
}

async function githubRequest<T>(url: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";

  const res = await fetch(url, { ...init, headers });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = typeof payload?.message === "string" ? payload.message : "GitHub API 请求失败";
    throw new Error(message);
  }
  return payload as T;
}

function githubPackageUrl(ref: GitHubPackageRef): string {
  return `github://${ref.owner}/${ref.repo}/${encodeURIComponent(ref.branch)}/${encodePath(ref.path)}`;
}

function parseGitHubPackageUrl(packageUrl: string): GitHubPackageRef {
  const url = new URL(packageUrl);
  if (url.protocol !== "github:") throw new Error("不是有效的 GitHub packageUrl");
  const [repo, branch, ...pathParts] = url.pathname.replace(/^\/+/, "").split("/");
  if (!url.hostname || !repo || !branch || pathParts.length === 0) {
    throw new Error("GitHub packageUrl 格式无效");
  }
  return {
    owner: url.hostname,
    repo,
    branch: decodeURIComponent(branch),
    path: pathParts.map(decodeURIComponent).join("/"),
  };
}

function s3PackageUrl(ref: S3PackageRef): string {
  return `s3://${ref.bucket}/${encodePath(ref.key)}`;
}

function parseS3PackageUrl(packageUrl: string): S3PackageRef {
  const url = new URL(packageUrl);
  if (url.protocol !== "s3:") throw new Error("不是有效的 S3 packageUrl");
  const key = url.pathname.replace(/^\/+/, "").split("/").map(decodeURIComponent).join("/");
  if (!url.hostname || !key) throw new Error("S3 packageUrl 格式无效");
  return { bucket: url.hostname, key };
}

async function uploadToGitHub(params: {
  skillSlug: string;
  version: string;
  fileName: string;
  content: Buffer;
}): Promise<SkillPackageUploadResult> {
  const config = getGitHubConfig();
  if (!config.token) throw new Error("缺少 GITHUB_SKILL_UPLOAD_TOKEN 或 GITHUB_TOKEN");

  const [owner, repoName] = config.repo.split("/");
  const repoApiUrl = `https://api.github.com/repos/${owner}/${repoName}`;
  const path = buildPackagePath(config.basePath, params.skillSlug, params.version, params.fileName);
  const encodedPath = encodePath(path);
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
        message: `Upload ${params.skillSlug} ${params.version} package`,
        branch: config.branch,
        content: params.content.toString("base64"),
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    },
    config.token
  );

  const packageUrl = githubPackageUrl({ owner, repo: repoName, branch: config.branch, path: uploaded.content.path });
  return {
    provider: "github",
    packageUrl,
    downloadUrl: uploaded.content.download_url || packageUrl,
    htmlUrl: uploaded.content.html_url,
    path: uploaded.content.path,
  };
}

function sha256Hex(value: Buffer | string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function hmac(key: Buffer | string, value: string): Buffer {
  return crypto.createHmac("sha256", key).update(value).digest();
}

function amzDate(date = new Date()): { dateStamp: string; dateTime: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { dateStamp: iso.slice(0, 8), dateTime: iso };
}

function signingKey(secretAccessKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  return hmac(kService, "aws4_request");
}

function s3Endpoint(config: S3Config, bucket: string, key: string): { url: URL; host: string; canonicalUri: string } {
  const endpoint = new URL(config.endpoint);
  const encodedKey = encodePath(key);
  if (config.forcePathStyle) {
    const basePath = endpoint.pathname.replace(/\/+$/g, "");
    endpoint.pathname = `${basePath}/${bucket}/${encodedKey}`;
    return { url: endpoint, host: endpoint.host, canonicalUri: endpoint.pathname };
  }

  endpoint.hostname = `${bucket}.${endpoint.hostname}`;
  endpoint.pathname = `/${encodedKey}`;
  return { url: endpoint, host: endpoint.host, canonicalUri: endpoint.pathname };
}

async function uploadToS3(params: {
  skillSlug: string;
  version: string;
  fileName: string;
  content: Buffer;
}): Promise<SkillPackageUploadResult> {
  const config = getS3Config();
  const key = buildPackagePath(config.basePath, params.skillSlug, params.version, params.fileName);
  const { url, host, canonicalUri } = s3Endpoint(config, config.bucket, key);
  const { dateStamp, dateTime } = amzDate();
  const payloadHash = sha256Hex(params.content);
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${dateTime}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = ["PUT", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", dateTime, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const signature = crypto.createHmac("sha256", signingKey(config.secretAccessKey, dateStamp, config.region)).update(stringToSign).digest("hex");

  const res = await fetch(url, {
    method: "PUT",
    body: new Uint8Array(params.content),
    headers: {
      Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      "Content-Type": "application/zip",
      "Content-Length": String(params.content.length),
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": dateTime,
    },
  });
  if (!res.ok) {
    const message = await res.text().catch(() => "");
    throw new Error(`S3/OBS 上传失败: ${res.status} ${message}`.trim());
  }

  const packageUrl = s3PackageUrl({ bucket: config.bucket, key });
  return {
    provider: "s3",
    packageUrl,
    downloadUrl: await resolveS3DownloadUrl(packageUrl),
    path: key,
  };
}

async function resolveGitHubDownloadUrl(packageUrl: string, requestUrl?: string): Promise<string> {
  const ref = parseGitHubPackageUrl(packageUrl);
  const config = getGitHubConfig();
  const repoApiUrl = `https://api.github.com/repos/${ref.owner}/${ref.repo}`;
  const contentUrl = `${repoApiUrl}/contents/${encodePath(ref.path)}?ref=${encodeURIComponent(ref.branch)}`;

  const repo = await githubRequest<{ private: boolean }>(repoApiUrl, {}, config.token);
  if (repo.private) {
    return absoluteUrl(`/api/packages/download?ref=${encodeURIComponent(encodeStorageRef(packageUrl))}`, requestUrl);
  }

  const content = await githubRequest<{ download_url: string | null; html_url: string }>(contentUrl, {}, config.token);
  return content.download_url || content.html_url;
}

async function resolveS3DownloadUrl(packageUrl: string): Promise<string> {
  const config = getS3Config();
  const ref = parseS3PackageUrl(packageUrl);
  const key = ref.key;

  if (config.publicBaseUrl) {
    return `${config.publicBaseUrl}/${encodePath(key)}`;
  }

  const { url, host, canonicalUri } = s3Endpoint(config, ref.bucket, key);
  const { dateStamp, dateTime } = amzDate();
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const credential = `${config.accessKeyId}/${credentialScope}`;
  const expires = Math.max(1, Math.min(config.presignExpiresSeconds, 604800));
  const params = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": credential,
    "X-Amz-Date": dateTime,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": "host",
  });
  const canonicalQuery = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([keyName, value]) => `${encodeURIComponent(keyName)}=${encodeURIComponent(value)}`)
    .join("&");
  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = ["GET", canonicalUri, canonicalQuery, canonicalHeaders, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", dateTime, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const signature = crypto.createHmac("sha256", signingKey(config.secretAccessKey, dateStamp, config.region)).update(stringToSign).digest("hex");
  url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
  return url.toString();
}

export async function uploadSkillPackage(params: {
  skillSlug: string;
  version: string;
  fileName: string;
  content: Buffer;
}): Promise<SkillPackageUploadResult> {
  return storageProvider() === "s3" ? uploadToS3(params) : uploadToGitHub(params);
}

export async function resolveSkillPackageDownloadUrl(
  packageUrl: string,
  requestUrl?: string
): Promise<SkillPackageDownloadResult> {
  if (/^https?:\/\//i.test(packageUrl)) {
    return { provider: "url", packageUrl, downloadUrl: packageUrl };
  }
  if (packageUrl.startsWith("github://")) {
    return { provider: "github", packageUrl, downloadUrl: await resolveGitHubDownloadUrl(packageUrl, requestUrl) };
  }
  if (packageUrl.startsWith("s3://")) {
    return { provider: "s3", packageUrl, downloadUrl: await resolveS3DownloadUrl(packageUrl) };
  }
  return { provider: "url", packageUrl, downloadUrl: packageUrl };
}

export function decodePackageDownloadRef(ref: string): string {
  return decodeStorageRef(ref);
}

export async function fetchSkillPackage(packageUrl: string): Promise<{ body: Buffer; fileName: string; contentType: string }> {
  if (packageUrl.startsWith("github://")) {
    const ref = parseGitHubPackageUrl(packageUrl);
    const config = getGitHubConfig();
    const content = await githubRequest<{ content: string; encoding: string; name: string }>(
      `https://api.github.com/repos/${ref.owner}/${ref.repo}/contents/${encodePath(ref.path)}?ref=${encodeURIComponent(ref.branch)}`,
      {},
      config.token
    );
    if (content.encoding !== "base64") throw new Error("GitHub 文件编码不受支持");
    return {
      body: Buffer.from(content.content.replace(/\s/g, ""), "base64"),
      fileName: content.name || ref.path.split("/").pop() || "skill.zip",
      contentType: "application/zip",
    };
  }

  const resolved = await resolveSkillPackageDownloadUrl(packageUrl);
  const res = await fetch(resolved.downloadUrl);
  if (!res.ok) throw new Error(`下载 zip 包失败: ${res.status}`);
  return {
    body: Buffer.from(await res.arrayBuffer()),
    fileName: packageUrl.split("/").pop() || "skill.zip",
    contentType: res.headers.get("content-type") || "application/zip",
  };
}
