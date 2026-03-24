import { NextRequest, NextResponse } from "next/server";
import { searchSkills } from "@/lib/search";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const query = searchParams.get("q")?.trim();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));

  if (!query) {
    return NextResponse.json(
      { error: "缺少搜索关键词参数 q" },
      { status: 400 }
    );
  }

  try {
    const result = await searchSkills(query, page, limit);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "搜索服务暂时不可用，请稍后重试" },
      { status: 500 }
    );
  }
}
