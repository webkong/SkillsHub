import { createHmac } from "crypto"

const INTEGRITY_SECRET = process.env.SKILL_INTEGRITY_SECRET || "skillshub-default-integrity-key"

/**
 * 生成 skill 内容的完整性签名
 * 使用 HMAC-SHA256，输出 hex 格式
 */
export function signSkillContent(content: string): string {
  return createHmac("sha256", INTEGRITY_SECRET)
    .update(content)
    .digest("hex")
}

/**
 * 验证 skill 内容的完整性签名
 */
export function verifySkillContent(content: string, signature: string): boolean {
  const expected = signSkillContent(content)
  // 使用 timing-safe 比较防止时序攻击
  if (expected.length !== signature.length) return false
  let result = 0
  for (let i = 0; i < expected.length; i++) {
    result |= expected.charCodeAt(i) ^ signature.charCodeAt(i)
  }
  return result === 0
}

/**
 * 生成 skill 包的完整性元数据
 * 包含文件列表和各文件的 hash
 */
export function generateIntegrityManifest(files: { path: string; content: string }[]): {
  signature: string
  files: { path: string; hash: string; size: number }[]
} {
  const fileHashes = files.map((f) => ({
    path: f.path,
    hash: createHmac("sha256", INTEGRITY_SECRET).update(f.content).digest("hex"),
    size: Buffer.byteLength(f.content),
  }))

  // 整体签名 = 所有文件 hash 拼接后再签名
  const combined = fileHashes.map((f) => `${f.path}:${f.hash}`).sort().join("\n")
  const signature = createHmac("sha256", INTEGRITY_SECRET).update(combined).digest("hex")

  return { signature, files: fileHashes }
}

/**
 * 验证完整性清单
 */
export function verifyIntegrityManifest(
  manifest: { signature: string; files: { path: string; hash: string }[] },
  actualFiles: { path: string; content: string }[]
): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  // 验证每个文件的 hash
  for (const expected of manifest.files) {
    const actual = actualFiles.find((f) => f.path === expected.path)
    if (!actual) {
      errors.push(`Missing file: ${expected.path}`)
      continue
    }
    const actualHash = createHmac("sha256", INTEGRITY_SECRET).update(actual.content).digest("hex")
    if (actualHash !== expected.hash) {
      errors.push(`Integrity mismatch: ${expected.path}`)
    }
  }

  // 验证整体签名
  const combined = manifest.files.map((f) => `${f.path}:${f.hash}`).sort().join("\n")
  const expectedSig = createHmac("sha256", INTEGRITY_SECRET).update(combined).digest("hex")
  if (expectedSig !== manifest.signature) {
    errors.push("Manifest signature mismatch")
  }

  return { valid: errors.length === 0, errors }
}
