"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";

export async function toggleFavorite(skillId: string) {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "请先登录" };
  }

  const userId = session.user.id;
  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { authorId: true, visibility: true, isPublished: true },
  });
  if (!skill || (skill.visibility !== "PUBLIC" && skill.authorId !== userId)) {
    return { error: "Skill 不存在" };
  }

  const existing = await prisma.favorite.findUnique({
    where: { userId_skillId: { userId, skillId } },
  });

  if (existing) {
    await prisma.favorite.delete({
      where: { id: existing.id },
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/favorites");
    return { favorited: false };
  }

  await prisma.favorite.create({
    data: { userId, skillId },
  });
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/favorites");
  return { favorited: true };
}
