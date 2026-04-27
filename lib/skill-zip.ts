import { inflateRawSync } from "zlib";
import { validateSkillMd, type ValidationError } from "@/lib/validators";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;

const MAX_ENTRIES = 200;
const MAX_UNCOMPRESSED_SIZE = 100 * 1024 * 1024;
const MAX_SKILL_MD_SIZE = 1024 * 1024;

export interface SkillZipEntry {
  path: string;
  compressedSize: number;
  uncompressedSize: number;
  isDirectory: boolean;
}

export interface SkillZipValidationResult {
  valid: boolean;
  errors: ValidationError[];
  skillMdContent?: string;
  skillMdPath?: string;
  rootDir?: string;
  entries: SkillZipEntry[];
}

interface CentralDirectoryEntry extends SkillZipEntry {
  method: number;
  flags: number;
  localHeaderOffset: number;
  externalAttributes: number;
}

function error(field: string, message: string, suggestion?: string): ValidationError {
  return { line: 1, field, message, suggestion };
}

function normalizeZipPath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, "/");
  if (!normalized || normalized.includes("\0")) return null;
  if (normalized.startsWith("/") || /^[a-zA-Z]:\//.test(normalized)) return null;

  const parts = normalized.split("/");
  if (parts.some((part) => part === "..")) return null;

  return parts.filter((part) => part && part !== ".").join("/");
}

function isIgnoredZipEntry(path: string): boolean {
  return (
    path === "__MACOSX" ||
    path.startsWith("__MACOSX/") ||
    path.endsWith("/.DS_Store") ||
    path === ".DS_Store"
  );
}

function findEndOfCentralDirectory(buffer: Buffer): number {
  const maxCommentLength = 0xffff;
  const minOffset = Math.max(0, buffer.length - maxCommentLength - 22);

  for (let offset = buffer.length - 22; offset >= minOffset; offset--) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) {
      return offset;
    }
  }

  return -1;
}

function parseCentralDirectory(buffer: Buffer): {
  entries: CentralDirectoryEntry[];
  errors: ValidationError[];
} {
  const errors: ValidationError[] = [];
  const eocdOffset = findEndOfCentralDirectory(buffer);
  if (eocdOffset === -1) {
    return {
      entries: [],
      errors: [error("zip", "无法识别 zip 文件结构", "请上传标准 .zip 文件")],
    };
  }

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirectorySize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (entryCount > MAX_ENTRIES) {
    errors.push(error("zip", `zip 文件条目过多（${entryCount}/${MAX_ENTRIES}）`));
  }

  if (centralDirectoryOffset + centralDirectorySize > buffer.length) {
    return {
      entries: [],
      errors: [error("zip", "zip 中央目录损坏或不完整")],
    };
  }

  const entries: CentralDirectoryEntry[] = [];
  let offset = centralDirectoryOffset;
  let totalUncompressedSize = 0;

  for (let i = 0; i < entryCount; i++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_DIR_SIGNATURE) {
      errors.push(error("zip", "zip 中央目录条目损坏"));
      break;
    }

    const flags = buffer.readUInt16LE(offset + 8);
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const externalAttributes = buffer.readUInt32LE(offset + 38);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const fileNameStart = offset + 46;
    const fileNameEnd = fileNameStart + fileNameLength;

    if (fileNameEnd > buffer.length) {
      errors.push(error("zip", "zip 文件名数据损坏"));
      break;
    }

    const rawPath = buffer.subarray(fileNameStart, fileNameEnd).toString("utf8");
    const safePath = normalizeZipPath(rawPath);
    if (!safePath) {
      errors.push(error("path", `zip 包含不安全路径: ${rawPath}`));
    } else if (!isIgnoredZipEntry(safePath)) {
      const isDirectory = rawPath.endsWith("/");
      if ((flags & 0x1) === 0x1) {
        errors.push(error("zip", `不支持加密文件: ${safePath}`));
      }
      if (!isDirectory && method !== 0 && method !== 8) {
        errors.push(error("zip", `不支持的压缩方法 ${method}: ${safePath}`));
      }

      totalUncompressedSize += uncompressedSize;
      entries.push({
        path: safePath,
        compressedSize,
        uncompressedSize,
        isDirectory,
        method,
        flags,
        localHeaderOffset,
        externalAttributes,
      });
    }

    offset = fileNameEnd + extraLength + commentLength;
  }

  if (totalUncompressedSize > MAX_UNCOMPRESSED_SIZE) {
    errors.push(error("zip", `zip 解压后体积不能超过 ${MAX_UNCOMPRESSED_SIZE / 1024 / 1024}MB`));
  }

  return { entries, errors };
}

function getSkillRoot(entries: SkillZipEntry[]): {
  rootDir?: string;
  skillMdPath?: string;
  errors: ValidationError[];
} {
  const files = entries.filter((entry) => !entry.isDirectory);
  const rootSkillMd = files.find((entry) => entry.path.toLowerCase() === "skill.md");
  if (rootSkillMd) {
    return { skillMdPath: rootSkillMd.path, rootDir: "", errors: [] };
  }

  const topLevelDirs = new Set<string>();
  for (const file of files) {
    const [topLevel] = file.path.split("/");
    if (topLevel) topLevelDirs.add(topLevel);
  }

  if (topLevelDirs.size !== 1) {
    return {
      errors: [
        error(
          "structure",
          "zip 包必须在根目录包含 SKILL.md，或只包含一个顶层 skill 目录",
          "请把 SKILL.md 放在 zip 根目录，或压缩单个 skill 文件夹"
        ),
      ],
    };
  }

  const [rootDir] = Array.from(topLevelDirs);
  const nestedSkillMd = files.find(
    (entry) => entry.path.toLowerCase() === `${rootDir.toLowerCase()}/skill.md`
  );

  if (!nestedSkillMd) {
    return {
      errors: [
        error(
          "structure",
          "zip 包中未找到 SKILL.md",
          "请确保包内包含符合规范的 SKILL.md 文件"
        ),
      ],
    };
  }

  return { rootDir, skillMdPath: nestedSkillMd.path, errors: [] };
}

function readEntry(buffer: Buffer, entry: CentralDirectoryEntry): Buffer {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buffer.length || buffer.readUInt32LE(offset) !== LOCAL_FILE_SIGNATURE) {
    throw new Error(`本地文件头损坏: ${entry.path}`);
  }

  const fileNameLength = buffer.readUInt16LE(offset + 26);
  const extraLength = buffer.readUInt16LE(offset + 28);
  const dataStart = offset + 30 + fileNameLength + extraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buffer.length) {
    throw new Error(`文件数据损坏: ${entry.path}`);
  }

  const compressed = buffer.subarray(dataStart, dataEnd);
  if (entry.method === 0) return Buffer.from(compressed);
  if (entry.method === 8) return inflateRawSync(compressed);

  throw new Error(`不支持的压缩方法 ${entry.method}: ${entry.path}`);
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipLocalHeader(path: string, content: Buffer): Buffer {
  const name = Buffer.from(path, "utf8");
  const header = Buffer.alloc(30);
  header.writeUInt32LE(LOCAL_FILE_SIGNATURE, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x0800, 6);
  header.writeUInt16LE(0, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(0, 12);
  header.writeUInt32LE(crc32(content), 14);
  header.writeUInt32LE(content.length, 18);
  header.writeUInt32LE(content.length, 22);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(0, 28);
  return Buffer.concat([header, name, content]);
}

function zipCentralHeader(
  path: string,
  content: Buffer,
  localHeaderOffset: number,
  externalAttributes: number
): Buffer {
  const name = Buffer.from(path, "utf8");
  const header = Buffer.alloc(46);
  header.writeUInt32LE(CENTRAL_DIR_SIGNATURE, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(20, 6);
  header.writeUInt16LE(0x0800, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(0, 12);
  header.writeUInt16LE(0, 14);
  header.writeUInt32LE(crc32(content), 16);
  header.writeUInt32LE(content.length, 20);
  header.writeUInt32LE(content.length, 24);
  header.writeUInt16LE(name.length, 28);
  header.writeUInt16LE(0, 30);
  header.writeUInt16LE(0, 32);
  header.writeUInt16LE(0, 34);
  header.writeUInt16LE(0, 36);
  header.writeUInt32LE(externalAttributes, 38);
  header.writeUInt32LE(localHeaderOffset, 42);
  return Buffer.concat([header, name]);
}

export function rewriteSkillZipSkillMd(buffer: Buffer, skillMdPath: string, skillMdContent: string): Buffer {
  const { entries, errors } = parseCentralDirectory(buffer);
  if (errors.length > 0) {
    throw new Error(errors[0].message);
  }

  const files = entries.filter((entry) => !entry.isDirectory && !isIgnoredZipEntry(entry.path));
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of files) {
    const content = entry.path === skillMdPath
      ? Buffer.from(skillMdContent, "utf8")
      : readEntry(buffer, entry);
    const local = zipLocalHeader(entry.path, content);
    const central = zipCentralHeader(entry.path, content, offset, entry.externalAttributes);
    localParts.push(local);
    centralParts.push(central);
    offset += local.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(EOCD_SIGNATURE, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

export function validateSkillZip(
  buffer: Buffer,
  options: { validateSkillMdContent?: boolean } = {}
): SkillZipValidationResult {
  const shouldValidateSkillMd = options.validateSkillMdContent !== false;
  if (buffer.length === 0) {
    return {
      valid: false,
      errors: [error("zip", "文件不能为空")],
      entries: [],
    };
  }

  const { entries, errors } = parseCentralDirectory(buffer);
  const publicEntries = entries.map(({ method: _method, flags: _flags, localHeaderOffset: _offset, ...entry }) => entry);

  if (entries.length === 0) {
    errors.push(error("zip", "zip 包不能为空"));
  }

  const root = getSkillRoot(publicEntries);
  errors.push(...root.errors);

  let skillMdContent: string | undefined;
  if (root.skillMdPath) {
    const skillMdEntry = entries.find((entry) => entry.path === root.skillMdPath);
    if (!skillMdEntry) {
      errors.push(error("structure", "无法读取 SKILL.md"));
    } else if (skillMdEntry.uncompressedSize > MAX_SKILL_MD_SIZE) {
      errors.push(error("SKILL.md", "SKILL.md 文件不能超过 1MB"));
    } else {
      try {
        skillMdContent = readEntry(buffer, skillMdEntry).toString("utf8");
        if (shouldValidateSkillMd) {
          const skillMdValidation = validateSkillMd(skillMdContent);
          errors.push(...skillMdValidation.errors);
        }
      } catch (err) {
        errors.push(error("SKILL.md", err instanceof Error ? err.message : "SKILL.md 解压失败"));
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    skillMdContent,
    skillMdPath: root.skillMdPath,
    rootDir: root.rootDir,
    entries: publicEntries,
  };
}
