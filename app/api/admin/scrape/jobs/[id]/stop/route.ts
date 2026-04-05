import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requestStop } from "@/lib/scraper/queue";

/**
 * POST /api/admin/scrape/jobs/[id]/stop - 停止任务
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await requestStop(params.id);
  return NextResponse.json({ message: "已发送停止信号" });
}
