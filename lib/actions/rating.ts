"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";

export async function submitRating(
  skillId: string,
  score: number,
  comment?: string
) {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "请先登录" };
  }

  if (score < 1 || score > 5 || !Number.isInteger(score)) {
    return { error: "评分必须为 1-5 的整数" };
  }

  const userId = session.user.id;
  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { authorId: true, visibility: true, isPublished: true, namespace: true, slug: true },
  });
  if (!skill || (skill.visibility !== "PUBLIC" && skill.authorId !== userId)) {
    return { error: "Skill 不存在" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.rating.upsert({
      where: { userId_skillId: { userId, skillId } },
      create: { userId, skillId, score, comment: comment || null },
      update: { score, comment: comment || null },
    });

    // 重新计算 Skill 的平均评分
    const aggregate = await tx.rating.aggregate({
      where: { skillId },
      _avg: { score: true },
      _count: { score: true },
    });

    await tx.skill.update({
      where: { id: skillId },
      data: {
        ratingAvg: aggregate._avg.score ?? 0,
        ratingCount: aggregate._count.score,
      },
    });
  });

  revalidatePath(`/skills/${skill.namespace}/${skill.slug}`);
  return { success: true };
}
