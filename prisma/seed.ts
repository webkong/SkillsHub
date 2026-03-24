import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const categories = [
  {
    name: "写作",
    slug: "writing",
    icon: "📝",
    children: [
      { name: "文案", slug: "copywriting", icon: "✍️" },
      { name: "翻译", slug: "translation", icon: "🌐" },
      { name: "博客", slug: "blogging", icon: "📰" },
    ],
  },
  {
    name: "编程",
    slug: "coding",
    icon: "💻",
    children: [
      { name: "前端", slug: "frontend", icon: "🖥️" },
      { name: "后端", slug: "backend", icon: "⚙️" },
      { name: "DevOps", slug: "devops", icon: "🚀" },
    ],
  },
  {
    name: "设计",
    slug: "design",
    icon: "🎨",
    children: [
      { name: "UI设计", slug: "ui-design", icon: "📱" },
      { name: "平面设计", slug: "graphic-design", icon: "🖼️" },
    ],
  },
  {
    name: "数据",
    slug: "data",
    icon: "📊",
    children: [
      { name: "数据分析", slug: "data-analysis", icon: "📈" },
      { name: "数据可视化", slug: "data-visualization", icon: "📉" },
    ],
  },
  {
    name: "工具",
    slug: "tools",
    icon: "🔧",
    children: [
      { name: "效率工具", slug: "productivity", icon: "⚡" },
      { name: "自动化", slug: "automation", icon: "🤖" },
    ],
  },
];

async function main() {
  console.log("🌱 开始插入种子数据...");

  for (const cat of categories) {
    const parent = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, icon: cat.icon },
      create: { name: cat.name, slug: cat.slug, icon: cat.icon },
    });

    for (const child of cat.children) {
      await prisma.category.upsert({
        where: { slug: child.slug },
        update: { name: child.name, icon: child.icon, parentId: parent.id },
        create: {
          name: child.name,
          slug: child.slug,
          icon: child.icon,
          parentId: parent.id,
        },
      });
    }
  }

  console.log("✅ 种子数据插入完成");
}

main()
  .catch((e) => {
    console.error("❌ 种子数据插入失败:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
