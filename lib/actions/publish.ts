"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { validateSkillMd } from "@/lib/validators";
import { generateEmbedding } from "@/lib/search";
import { performSecurityScan } from "@/lib/security";
import type { SecurityFinding } from "@/lib/security";
import { parseFrontmatterFields, parseAgentList, generateSlug } from "@/lib/skill-utils";
import { resolvePublishNamespace } from "@/lib/skill-namespace";
import type { SkillVisibility } from "@prisma/client";
import { revalidatePath } from "next/cache";

/**
 * 切换 Skill 发布状态（停止发布 / 重新发布）
 */
export async function toggleSkillPublish(
  skillId: string
): Promise<{ success?: boolean; error?: string }> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "请先登录" };
  }

  const role = (session.user as unknown as { role: string }).role ?? "USER";
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return { error: "需要 Developer 或 Admin 角色" };
  }

  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { authorId: true, isPublished: true },
  });

  if (!skill) {
    return { error: "Skill 不存在" };
  }

  if (skill.authorId !== session.user.id) {
    return { error: "无权操作此 Skill" };
  }

  await prisma.skill.update({
    where: { id: skillId },
    data: { isPublished: !skill.isPublished },
  });

  revalidatePath("/dashboard/skills");
  revalidatePath("/");
  return { success: true };
}

export async function updateSkillVisibility(
  skillId: string,
  visibility: SkillVisibility
): Promise<{ success?: boolean; error?: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "请先登录" };

  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { authorId: true },
  });
  if (!skill) return { error: "Skill 不存在" };
  if (skill.authorId !== session.user.id) return { error: "无权操作此 Skill" };

  await prisma.skill.update({
    where: { id: skillId },
    data: { visibility },
  });

  revalidatePath("/dashboard/skills");
  revalidatePath("/");
  return { success: true };
}

export async function deleteUnpublishedSkill(
  skillId: string
): Promise<{ success?: boolean; error?: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "请先登录" };

  const role = (session.user as unknown as { role: string }).role ?? "USER";
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return { error: "需要 Developer 或 Admin 角色" };
  }

  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { authorId: true, isPublished: true },
  });
  if (!skill) return { error: "Skill 不存在" };
  if (skill.authorId !== session.user.id) return { error: "无权删除此 Skill" };
  if (skill.isPublished) return { error: "已发布的 Skill 不能删除，请先停止发布或保留记录" };

  await prisma.$transaction(async (tx) => {
    await tx.stackItem.deleteMany({ where: { skillId } });
    await tx.skill.delete({ where: { id: skillId } });
  });

  revalidatePath("/dashboard/skills");
  revalidatePath("/");
  return { success: true };
}

interface PublishResult {
  success?: boolean;
  skillId?: string;
  error?: string;
  validationErrors?: { line: number; field: string; message: string; suggestion?: string }[];
  securityFindings?: SecurityFinding[];
}

/**
 * 发布 Skill Server Action
 */
export async function publishSkill(
  content: string,
  options: {
    visibility?: SkillVisibility;
    namespaceType?: "user" | "group";
    groupId?: string | null;
    blockHighRisk?: boolean;
  } = {}
): Promise<PublishResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "请先登录" };
  }

  const userId = session.user.id;
  const role = (session.user as unknown as { role: string }).role ?? "USER";
  if (role !== "DEVELOPER" && role !== "ADMIN") {
    return { error: "需要 Developer 或 Admin 角色才能发布 Skill" };
  }

  // 1. 验证 SKILL_MD
  const validation = validateSkillMd(content);
  if (!validation.valid) {
    return { error: "SKILL_MD 格式验证失败", validationErrors: validation.errors };
  }

  // 2. 解析 frontmatter
  const fields = parseFrontmatterFields(content);
  const name = fields.name;
  const version = fields.version;
  const description = fields.description;
  const categorySlug = fields.category;
  const agentsRaw = fields.supportedAgents || "";
  const agents = parseAgentList(agentsRaw);

  const slug = generateSlug(name);
  const visibility = options.visibility === "PUBLIC" ? "PUBLIC" : "PRIVATE";
  const blockHighRisk = options.blockHighRisk !== false;
  const namespaceResult = await resolvePublishNamespace(userId, {
    namespaceType: options.namespaceType || "user",
    groupId: options.groupId,
  });
  if (namespaceResult.error || !namespaceResult.namespace) {
    return { error: namespaceResult.error || "无法解析发布路径" };
  }

  // 同一个命名空间下 slug 唯一
  const existing = await prisma.skill.findUnique({
    where: { namespace_slug: { namespace: namespaceResult.namespace, slug } },
  });
  if (existing) {
    return { error: `@${namespaceResult.namespace}/${slug} 已存在，请使用其他名称` };
  }

  // 3. 生成 embedding（graceful failure）
  let embedding: number[] | null = null;
  try {
    embedding = await generateEmbedding(`${name} ${description}`);
  } catch (err) {
    console.warn("[publish] embedding 生成失败，该 Skill 将无法被语义搜索命中:", err instanceof Error ? err.message : err);
  }

  // 4. 查找或创建分类
  let category = await prisma.category.findUnique({ where: { slug: categorySlug } });
  if (!category) {
    category = await prisma.category.create({
      data: { name: categorySlug || "其他", slug: categorySlug || "other", icon: "🔧" },
    });
  }

  // 5. 在事务中创建 Skill + SkillVersion + SecurityReport
  const validAgents = agents.filter((a) =>
    ["CLAUDE", "CODEX", "GEMINI", "COPILOT", "CUSTOM"].includes(a)
  ) as ("CLAUDE" | "CODEX" | "GEMINI" | "COPILOT" | "CUSTOM")[];

  try {
    const skill = await prisma.$transaction(async (tx) => {
      // 创建 Skill 记录（先设为未发布，安全扫描通过后再发布）
      const newSkill = await tx.skill.create({
        data: {
          name,
          slug,
          namespace: namespaceResult.namespace,
          visibility,
          description,
          content,
          authorId: userId,
          groupId: namespaceResult.groupId,
          categoryId: category!.id,
          supportedAgents: validAgents,
          isPublished: false,
          ...(embedding
            ? {
                embedding: {
                  set: `[${embedding.join(",")}]`,
                } as never,
              }
            : {}),
        },
      });

      // 创建 SkillVersion
      const skillVersion = await tx.skillVersion.create({
        data: {
          skillId: newSkill.id,
          version,
          content,
          changelog: "初始发布",
          isActive: true,
        },
      });

      return { skill: newSkill, versionId: skillVersion.id };
    });

    // 事务完成后执行安全扫描
    const scanResult = await performSecurityScan(skill.skill.id, skill.versionId, content);

    // Monaco/手工发布沿用阻断策略；zip 上传仅记录扫描报告，失败只反馈 Skill 规范问题。
    if (blockHighRisk && scanResult.riskLevel === "HIGH") {
      revalidatePath("/publish");
      return {
        error: "安全扫描检测到高风险项，发布已阻止，请修复后重新提交",
        securityFindings: scanResult.findings.filter((finding) => !finding.passed),
      };
    }

    // 安全扫描通过，设为已发布
    await prisma.skill.update({
      where: { id: skill.skill.id },
      data: { isPublished: true, visibility },
    });

    revalidatePath("/publish");
    revalidatePath("/");
    return { success: true, skillId: skill.skill.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "发布失败，请稍后重试";
    return { error: message };
  }
}
