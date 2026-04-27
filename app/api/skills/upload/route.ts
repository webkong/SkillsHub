import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { uploadSkillPackage } from "@/lib/skill-package-storage"
import { publishSkill } from "@/lib/actions/publish"
import { parseFrontmatterFields, generateSlug, upsertFrontmatterFields } from "@/lib/skill-utils"
import { rewriteSkillZipSkillMd, validateSkillZip } from "@/lib/skill-zip"
import { resolvePublishNamespace } from "@/lib/skill-namespace"
import type { SkillVisibility } from "@prisma/client"

const MAX_SIZE = 50 * 1024 * 1024

export const runtime = "nodejs"

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get("file") as File | null
    const visibility = formData.get("visibility") === "PUBLIC" ? "PUBLIC" : "PRIVATE"
    const namespaceType = formData.get("namespaceType") === "group" ? "group" : "user"
    const groupId = formData.get("groupId")?.toString() || null
    const versionInput = formData.get("version")?.toString().trim() || "1.0.0"
    const rawCategoryInput = formData.get("category")?.toString().trim() || "tools"
    const categoryInput = generateSlug(rawCategoryInput) || "tools"
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "请先登录" }, { status: 401 })
    }
    const namespaceResult = await resolvePublishNamespace(session.user.id, { namespaceType, groupId })
    if (namespaceResult.error || !namespaceResult.namespace) {
      return NextResponse.json({ error: namespaceResult.error || "无法解析发布路径" }, { status: 400 })
    }
    const authorInput = namespaceResult.namespace

    if (!file) {
      return NextResponse.json({ error: "缺少 zip 文件" }, { status: 400 })
    }
    if (!file.name.toLowerCase().endsWith(".zip")) {
      return NextResponse.json({ error: "仅支持 .zip 格式" }, { status: 400 })
    }
    if (file.size <= 0) {
      return NextResponse.json({ error: "文件不能为空" }, { status: 400 })
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "文件大小不能超过 50MB" }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const zipValidation = validateSkillZip(buffer, { validateSkillMdContent: false })
    if (!zipValidation.valid || !zipValidation.skillMdContent) {
      return NextResponse.json(
        {
          error: "Skill zip 校验失败",
          validationErrors: zipValidation.errors,
        },
        { status: 400 }
      )
    }
    if (!zipValidation.skillMdPath) {
      return NextResponse.json(
        { error: "Skill zip 校验失败", validationErrors: [{ field: "SKILL.md", message: "无法定位 SKILL.md" }] },
        { status: 400 }
      )
    }

    const enrichedSkillMdContent = upsertFrontmatterFields(zipValidation.skillMdContent, {
      version: versionInput,
      author: authorInput,
      category: categoryInput,
    })

    const fields = parseFrontmatterFields(enrichedSkillMdContent)
    const name = fields.name
    const version = fields.version
    const slug = generateSlug(name)
    const packageBuffer = rewriteSkillZipSkillMd(buffer, zipValidation.skillMdPath, enrichedSkillMdContent)

    const publishResult = await publishSkill(enrichedSkillMdContent, {
      visibility: visibility as SkillVisibility,
      namespaceType,
      groupId,
    })
    if (publishResult.validationErrors) {
      return NextResponse.json(
        {
          error: "SKILL.md 格式验证失败",
          validationErrors: publishResult.validationErrors,
        },
        { status: 400 }
      )
    }
    if (publishResult.error || !publishResult.skillId) {
      return NextResponse.json(
        { error: publishResult.error || "发布失败", securityFindings: publishResult.securityFindings },
        { status: 400 }
      )
    }

    const activeVersion = await prisma.skillVersion.findFirst({
      where: { skillId: publishResult.skillId, isActive: true },
      orderBy: { createdAt: "desc" },
      select: { id: true, version: true, skill: { select: { namespace: true } } },
    })
    if (!activeVersion) {
      return NextResponse.json({ error: "Skill 已创建，但未找到可关联的版本" }, { status: 500 })
    }

    const timestamp = Date.now()
    const uploaded = await uploadSkillPackage({
      skillSlug: `${activeVersion.skill.namespace}-${slug}`,
      version: activeVersion.version || version,
      fileName: `${slug}-${activeVersion.version || version}-${timestamp}.zip`,
      content: packageBuffer,
    })

    await prisma.skillVersion.update({
      where: { id: activeVersion.id },
      data: { packageUrl: uploaded.packageUrl },
    })

    return NextResponse.json({
      success: true,
      skillId: publishResult.skillId,
      url: uploaded.downloadUrl,
      packageUrl: uploaded.packageUrl,
      storageProvider: uploaded.provider,
      githubUrl: uploaded.htmlUrl,
      path: uploaded.path,
      skillMdPath: zipValidation.skillMdPath,
    })
  } catch (error) {
    console.error("Skill zip 发布失败:", error)
    const message = error instanceof Error ? error.message : "Skill zip 发布失败"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
