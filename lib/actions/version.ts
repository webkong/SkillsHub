"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { validateSkillMd } from "@/lib/validators";
import { performSecurityScan } from "@/lib/security";
import { parseFrontmatterFields } from "@/lib/skill-utils";
import { revalidatePath } from "next/cache";

interface VersionResult {
  success?: boolean;
  error?: string;
  validationErrors?: { line: number; field: string; message: string; suggestion?: string }[];
}

/**
 * 提交新版本 Server Action
 */
export async function submitNewVersion(
  skillId: string,
  content: string,
  changelog?: string
): Promise<VersionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "请先登录" };
  }

  const role = (session.user as unknown as { role: string }).role ?? "USER";
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return { error: "需要 Developer 或 Admin 角色" };
  }

  // 验证 skill 存在且为当前用户所有
  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { id: true, authorId: true },
  });

  if (!skill) {
    return { error: "Skill 不存在" };
  }
  if (skill.authorId !== session.user.id) {
    return { error: "只有 Skill 作者才能提交新版本" };
  }

  // 验证 SKILL_MD 格式
  const validation = validateSkillMd(content);
  if (!validation.valid) {
    return { error: "SKILL_MD 格式验证失败", validationErrors: validation.errors };
  }

  // 解析版本号
  const fields = parseFrontmatterFields(content);
  const version = fields.version;
  if (!version) {
    return { error: "无法从 frontmatter 中解析版本号" };
  }

  // 检查版本号是否已存在
  const existingVersion = await prisma.skillVersion.findUnique({
    where: { skillId_version: { skillId, version } },
  });
  if (existingVersion) {
    return { error: `版本 ${version} 已存在，请使用新的版本号` };
  }

  try {
    const newVersionId = await prisma.$transaction(async (tx) => {
      // 将所有现有版本设为非活跃
      await tx.skillVersion.updateMany({
        where: { skillId },
        data: { isActive: false },
      });

      // 创建新版本
      const newVersion = await tx.skillVersion.create({
        data: {
          skillId,
          version,
          content,
          changelog: changelog || undefined,
          isActive: true,
        },
      });

      // 更新 Skill 的 content
      await tx.skill.update({
        where: { id: skillId },
        data: { content },
      });

      return newVersion.id;
    });

    // 事务完成后执行安全扫描
    const scanResult = await performSecurityScan(skillId, newVersionId, content);

    revalidatePath(`/publish/${skillId}/edit`);
    revalidatePath(`/skills/${skillId}`);
    revalidatePath("/publish");

    if (scanResult.riskLevel === "HIGH") {
      return { error: "安全扫描检测到高风险项，该版本发布已阻止，请修复后重新提交" };
    }

    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "提交新版本失败";
    return { error: message };
  }
}


/**
 * 版本回滚 Server Action
 */
export async function rollbackVersion(
  skillId: string,
  versionId: string
): Promise<VersionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "请先登录" };
  }

  const role = (session.user as unknown as { role: string }).role ?? "USER";
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return { error: "需要 Developer 或 Admin 角色" };
  }

  // 验证 skill 存在且为当前用户所有
  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { id: true, authorId: true },
  });

  if (!skill) {
    return { error: "Skill 不存在" };
  }
  if (skill.authorId !== session.user.id) {
    return { error: "只有 Skill 作者才能回滚版本" };
  }

  // 验证目标版本存在
  const targetVersion = await prisma.skillVersion.findUnique({
    where: { id: versionId },
    select: { id: true, skillId: true, content: true, version: true },
  });

  if (!targetVersion || targetVersion.skillId !== skillId) {
    return { error: "目标版本不存在或不属于该 Skill" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      // 将所有版本设为非活跃
      await tx.skillVersion.updateMany({
        where: { skillId },
        data: { isActive: false },
      });

      // 将目标版本设为活跃
      await tx.skillVersion.update({
        where: { id: versionId },
        data: { isActive: true },
      });

      // 更新 Skill 的 content 为目标版本内容
      await tx.skill.update({
        where: { id: skillId },
        data: { content: targetVersion.content },
      });
    });

    revalidatePath(`/publish/${skillId}/edit`);
    revalidatePath(`/skills/${skillId}`);
    revalidatePath("/publish");
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "版本回滚失败";
    return { error: message };
  }
}
