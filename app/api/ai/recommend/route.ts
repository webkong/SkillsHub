import { recommendSkills } from "@/lib/ai"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { description } = body as { description?: string }

    if (!description?.trim()) {
      return NextResponse.json(
        { error: "description 参数不能为空" },
        { status: 400 }
      )
    }

    if (description.length > 500) {
      return NextResponse.json(
        { error: "description 不能超过 500 字符" },
        { status: 400 }
      )
    }

    const result = await recommendSkills(description)
    return NextResponse.json(result)
  } catch (err) {
    console.error("AI recommend error:", err)
    return NextResponse.json(
      { error: "推荐服务暂时不可用，请稍后重试" },
      { status: 500 }
    )
  }
}
