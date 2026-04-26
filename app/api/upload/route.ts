import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { uploadSkillPackage } from "@/lib/skill-package-storage"
import { parseFrontmatterFields } from "@/lib/skill-utils"
import { validateSkillZip } from "@/lib/skill-zip"

const MAX_SIZE = 50 * 1024 * 1024 // 50MB

export const runtime = "nodejs"

export async function POST(req: NextRequest) {
  try {
    // 校验登录状态
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "请先登录" }, { status: 401 })
    }

    // 校验角色权限
    const role = (session.user as unknown as { role: string }).role ?? "USER"
    if (role !== "DEVELOPER" && role !== "ADMIN") {
      return NextResponse.json({ error: "需要 Developer 或 Admin 权限" }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get("file") as File | null
    const skillId = formData.get("skillId") as string | null
    const versionId = formData.get("versionId") as string | null

    if (!file || !skillId || !versionId) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 })
    }

    // 校验文件格式
    if (!file.name.toLowerCase().endsWith(".zip")) {
      return NextResponse.json({ error: "仅支持 .zip 格式" }, { status: 400 })
    }

    // 校验文件大小
    if (file.size <= 0) {
      return NextResponse.json({ error: "文件不能为空" }, { status: 400 })
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "文件大小不能超过 50MB" }, { status: 400 })
    }

    // 校验 Skill 归属
    const skill = await prisma.skill.findUnique({
      where: { id: skillId },
      select: { authorId: true, slug: true, namespace: true, name: true },
    })
    if (!skill || skill.authorId !== session.user.id) {
      return NextResponse.json({ error: "Skill 不存在或无权操作" }, { status: 403 })
    }

    // 校验版本存在
    const version = await prisma.skillVersion.findUnique({
      where: { id: versionId },
      select: { skillId: true, version: true },
    })
    if (!version || version.skillId !== skillId) {
      return NextResponse.json({ error: "版本不存在" }, { status: 404 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const zipValidation = validateSkillZip(buffer)
    if (!zipValidation.valid || !zipValidation.skillMdContent) {
      return NextResponse.json(
        {
          error: "Skill zip 校验失败",
          validationErrors: zipValidation.errors,
        },
        { status: 400 }
      )
    }

    const fields = parseFrontmatterFields(zipValidation.skillMdContent)
    if (fields.name !== skill.name) {
      return NextResponse.json(
        { error: `SKILL.md 中的 name (${fields.name}) 必须与当前 Skill (${skill.name}) 一致` },
        { status: 400 }
      )
    }
    if (fields.version !== version.version) {
      return NextResponse.json(
        { error: `SKILL.md 中的 version (${fields.version}) 必须与当前版本 (${version.version}) 一致` },
        { status: 400 }
      )
    }

    const timestamp = Date.now()
    const fileName = `${skill.slug}-${version.version}-${timestamp}.zip`
    const uploaded = await uploadSkillPackage({
      skillSlug: `${skill.namespace}-${skill.slug}`,
      version: version.version,
      fileName,
      content: buffer,
    })

    // 更新 SkillVersion.packageUrl
    await prisma.skillVersion.update({
      where: { id: versionId },
      data: { packageUrl: uploaded.packageUrl },
    })

    return NextResponse.json({
      url: uploaded.downloadUrl,
      packageUrl: uploaded.packageUrl,
      storageProvider: uploaded.provider,
      githubUrl: uploaded.htmlUrl,
      path: uploaded.path,
      skillMdPath: zipValidation.skillMdPath,
    })
  } catch (error) {
    console.error("上传失败:", error)
    const message = error instanceof Error ? error.message : "上传失败，请重试"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
