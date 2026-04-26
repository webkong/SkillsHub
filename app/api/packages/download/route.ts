import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { decodePackageDownloadRef, fetchSkillPackage } from "@/lib/skill-package-storage"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const ref = req.nextUrl.searchParams.get("ref")
    const rawUrl = req.nextUrl.searchParams.get("url")
    const packageUrl = ref ? decodePackageDownloadRef(ref) : rawUrl

    if (!packageUrl) {
      return NextResponse.json({ error: "缺少 packageUrl" }, { status: 400 })
    }
    if (!packageUrl.startsWith("github://") && !packageUrl.startsWith("s3://")) {
      return NextResponse.json({ error: "不支持的 packageUrl" }, { status: 400 })
    }

    const knownPackage = await prisma.skillVersion.findFirst({
      where: { packageUrl },
      select: { skill: { select: { authorId: true, visibility: true, isPublished: true } } },
    })
    if (!knownPackage) {
      return NextResponse.json({ error: "zip 包不存在" }, { status: 404 })
    }
    const session = await auth()
    const canDownload =
      (knownPackage.skill.isPublished && knownPackage.skill.visibility === "PUBLIC") ||
      knownPackage.skill.authorId === session?.user?.id
    if (!canDownload) {
      return NextResponse.json({ error: "无权下载该 zip 包" }, { status: 404 })
    }

    const file = await fetchSkillPackage(packageUrl)
    return new NextResponse(new Uint8Array(file.body), {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.fileName.replace(/"/g, "")}"`,
        "Cache-Control": "private, max-age=60",
      },
    })
  } catch (error) {
    console.error("zip 包下载失败:", error)
    const message = error instanceof Error ? error.message : "zip 包下载失败"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
