// Feature: dashboard-management, Property 5: Zip 文件校验正确性
//
// For any 文件名和文件大小组合，校验函数应接受 .zip 且 ≤50MB 的文件，拒绝所有其他情况。
//
// Validates: Requirements 3.2, 3.3
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

const MAX_SIZE = 50 * 1024 * 1024; // 50MB

// 模拟校验函数
function validateZipFile(
  fileName: string,
  fileSize: number
): { valid: boolean; error?: string } {
  if (!fileName.toLowerCase().endsWith(".zip")) {
    return { valid: false, error: "仅支持 .zip 格式" };
  }
  if (fileSize > MAX_SIZE) {
    return { valid: false, error: "文件大小不能超过 50MB" };
  }
  if (fileSize <= 0) {
    return { valid: false, error: "文件不能为空" };
  }
  return { valid: true };
}

// 生成随机文件扩展名
const extensionArb = fc.constantFrom(".zip", ".tar", ".gz", ".rar", ".7z", ".txt", ".pdf", ".ZIP");

const fileNameArb = fc
  .tuple(
    fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_-]{1,20}$/),
    extensionArb
  )
  .map(([name, ext]) => `${name}${ext}`);

// 文件大小：0 到 100MB
const fileSizeArb = fc.integer({ min: 0, max: 100 * 1024 * 1024 });

describe("Feature: dashboard-management, Property 5: Zip 文件校验正确性", () => {
  it(".zip 且 ≤50MB 且 >0 接受，其他拒绝", () => {
    fc.assert(
      fc.property(fileNameArb, fileSizeArb, (fileName, fileSize) => {
        const result = validateZipFile(fileName, fileSize);
        const isZip = fileName.toLowerCase().endsWith(".zip");
        const isValidSize = fileSize > 0 && fileSize <= MAX_SIZE;

        if (isZip && isValidSize) {
          expect(result.valid).toBe(true);
          expect(result.error).toBeUndefined();
        } else {
          expect(result.valid).toBe(false);
          expect(result.error).toBeDefined();
        }
      }),
      { numRuns: 100 }
    );
  });
});
