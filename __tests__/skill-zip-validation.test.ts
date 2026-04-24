import { deflateRawSync } from "zlib";
import { describe, expect, it } from "vitest";
import { validateSkillZip } from "@/lib/skill-zip";

const validSkillMd = [
  "---",
  "name: my-skill",
  "version: 1.0.0",
  "description: A test skill",
  "author: test-author",
  "category: coding",
  "supportedAgents: [CLAUDE, CODEX]",
  "---",
  "",
  "# My Skill",
  "",
  "This is a test skill.",
].join("\n");

function makeZip(files: Record<string, string>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const [fileName, content] of Object.entries(files)) {
    const nameBuffer = Buffer.from(fileName);
    const raw = Buffer.from(content);
    const compressed = deflateRawSync(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt32LE(0, 10);
    localHeader.writeUInt32LE(0, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuffer, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt32LE(0, 12);
    centralHeader.writeUInt32LE(0, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuffer);

    offset += localHeader.length + nameBuffer.length + compressed.length;
  }

  const centralDirectoryOffset = offset;
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(centralDirectoryOffset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

describe("validateSkillZip", () => {
  it("accepts a skill zip with root SKILL.md", () => {
    const result = validateSkillZip(makeZip({ "SKILL.md": validSkillMd, "README.md": "hello" }));

    expect(result.valid).toBe(true);
    expect(result.skillMdPath).toBe("SKILL.md");
    expect(result.skillMdContent).toContain("name: my-skill");
  });

  it("accepts a single top-level skill directory", () => {
    const result = validateSkillZip(makeZip({ "my-skill/SKILL.md": validSkillMd }));

    expect(result.valid).toBe(true);
    expect(result.rootDir).toBe("my-skill");
    expect(result.skillMdPath).toBe("my-skill/SKILL.md");
  });

  it("rejects zips without SKILL.md", () => {
    const result = validateSkillZip(makeZip({ "README.md": "hello" }));

    expect(result.valid).toBe(false);
    expect(result.errors.some((err) => err.field === "structure")).toBe(true);
  });

  it("rejects unsafe paths", () => {
    const result = validateSkillZip(makeZip({ "SKILL.md": validSkillMd, "../escape.txt": "bad" }));

    expect(result.valid).toBe(false);
    expect(result.errors.some((err) => err.field === "path")).toBe(true);
  });

  it("returns SKILL.md validation errors", () => {
    const invalidSkillMd = validSkillMd.replace("version: 1.0.0", "version: nope");
    const result = validateSkillZip(makeZip({ "SKILL.md": invalidSkillMd }));

    expect(result.valid).toBe(false);
    expect(result.errors.some((err) => err.field === "version")).toBe(true);
  });
});
