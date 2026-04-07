import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { writeFile, mkdir } from "fs/promises"
import path from "path"

const MAX_SIZE = 50 * 1024 * 1024 // 50MB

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
    if (!file.name.endsWith(".zip")) {
      return NextResponse.json({ error: "仅支持 .zip 格式" }, { status: 400 })
    }

    // 校验文件大小
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "文件大小不能超过 50MB" }, { status: 400 })
    }

    // 校验 Skill 归属
    const skill = await prisma.skill.findUnique({
      where: { id: skillId },
      select: { authorId: true },
    })
    if (!skill || skill.authorId !== session.user.id) {
      return NextResponse.json({ error: "Skill 不存在或无权操作" }, { status: 403 })
    }

    // 校验版本存在
    const version = await prisma.skillVersion.findUnique({
      where: { id: versionId },
      select: { skillId: true },
    })
    if (!version || version.skillId !== skillId) {
      return NextResponse.json({ error: "版本不存在" }, { status: 404 })
    }

    // 存储文件
    const uploadDir = path.join(process.cwd(), "public", "uploads")
    await mkdir(uploadDir, { recursive: true })

    const timestamp = Date.now()
    const fileName = `${skillId}_${versionId}_${timestamp}.zip`
    const filePath = path.join(uploadDir, fileName)

    const buffer = Buffer.from(await file.arrayBuffer())
    await writeFile(filePath, buffer)

    const url = `/uploads/${fileName}`

    // 更新 SkillVersion.packageUrl
    await prisma.skillVersion.update({
      where: { id: versionId },
      data: { packageUrl: url },
    })

    return NextResponse.json({ url })
  } catch (error) {
    console.error("上传失败:", error)
    return NextResponse.json({ error: "上传失败，请重试" }, { status: 500 })
  }
}
