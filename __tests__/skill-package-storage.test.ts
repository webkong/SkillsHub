import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSkillPackageDownloadUrl } from "@/lib/skill-package-storage";

const ORIGINAL_ENV = process.env;

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.restoreAllMocks();
});

describe("skill package storage", () => {
  it("keeps existing http package urls installable", async () => {
    const result = await resolveSkillPackageDownloadUrl("https://example.com/skills/demo.zip");

    expect(result.provider).toBe("url");
    expect(result.downloadUrl).toBe("https://example.com/skills/demo.zip");
  });

  it("resolves public S3-compatible storage through a public base url", async () => {
    process.env = {
      ...ORIGINAL_ENV,
      S3_ENDPOINT: "https://obs.example.com",
      S3_BUCKET: "skill-packages",
      S3_ACCESS_KEY_ID: "access-key",
      S3_SECRET_ACCESS_KEY: "secret-key",
      S3_PUBLIC_BASE_URL: "https://cdn.example.com/packages/",
    };

    const result = await resolveSkillPackageDownloadUrl("s3://skill-packages/skills/demo/1.0.0/demo.zip");

    expect(result.provider).toBe("s3");
    expect(result.downloadUrl).toBe("https://cdn.example.com/packages/skills/demo/1.0.0/demo.zip");
  });

  it("uses the service download endpoint for private GitHub repositories", async () => {
    process.env = {
      ...ORIGINAL_ENV,
      GITHUB_SKILL_UPLOAD_REPO: "owner/private-packages",
      GITHUB_SKILL_UPLOAD_TOKEN: "token",
    };
    vi.stubGlobal("fetch", vi.fn(async () => {
      return Response.json({ private: true });
    }));

    const result = await resolveSkillPackageDownloadUrl(
      "github://owner/private-packages/main/skills/demo/1.0.0/demo.zip",
      "https://skills.example.com/api/cli/install/demo"
    );

    expect(result.provider).toBe("github");
    expect(result.downloadUrl).toMatch(/^https:\/\/skills\.example\.com\/api\/packages\/download\?ref=/);
  });
});
