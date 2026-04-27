"use server";

import { prisma } from "@/lib/db";

export async function getCategoryTree() {
  const categories = await prisma.category.findMany({
    where: { parentId: null },
    include: {
      children: {
        include: {
          _count: { select: { scrapedSkills: true } },
        },
      },
      _count: { select: { scrapedSkills: true } },
    },
    orderBy: { scrapedSkills: { _count: "desc" } },
  });

  return categories
    .map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon,
      skillCount:
        cat._count.scrapedSkills +
        cat.children.reduce((sum, child) => sum + child._count.scrapedSkills, 0),
      children: cat.children.map((child) => ({
        id: child.id,
        name: child.name,
        slug: child.slug,
        icon: child.icon,
        skillCount: child._count.scrapedSkills,
      })),
    }))
    .filter((c) => c.skillCount > 0);
}

export async function getCategorySkills(
  slug: string,
  page = 1,
  limit = 20,
  sortBy: "downloads" | "ratingAvg" | "createdAt" = "downloads"
) {
  const category = await prisma.category.findUnique({
    where: { slug },
    include: { children: { select: { id: true } } },
  });

  if (!category) return { skills: [], total: 0 };

  const categoryIds = [category.id, ...category.children.map((c) => c.id)];

  const [skills, total] = await Promise.all([
    prisma.scrapedSkill.findMany({
      where: { categoryId: { in: categoryIds }, isPublished: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        descriptionZh: true,
        downloads: true,
        stars: true,
        githubStars: true,
        author: true,
        version: true,
        category: { select: { name: true, slug: true } },
        createdAt: true,
      },
      orderBy: { [sortBy]: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.scrapedSkill.count({
      where: { categoryId: { in: categoryIds }, isPublished: true },
    }),
  ]);

  return { skills: skills.map((skill) => ({ ...skill, author: "@default" })), total };
}

export async function getAllSkills(
  page = 1,
  limit = 20,
  sortBy: "downloads" | "ratingAvg" | "createdAt" = "downloads"
) {
  const [skills, total] = await Promise.all([
    prisma.scrapedSkill.findMany({
      where: { isPublished: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        descriptionZh: true,
        downloads: true,
        stars: true,
        githubStars: true,
        author: true,
        version: true,
        category: { select: { name: true, slug: true } },
        createdAt: true,
      },
      orderBy: { [sortBy]: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.scrapedSkill.count({ where: { isPublished: true } }),
  ]);

  return { skills: skills.map((skill) => ({ ...skill, author: "@default" })), total };
}
