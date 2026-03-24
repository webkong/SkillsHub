import { getCategoryTree } from "@/lib/actions/category"
import { CategoriesClient } from "./categories-client"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "分类浏览 - SkillsHub",
  description: "按场景、职业或技术分类浏览 AI Agent Skills",
}

export default async function CategoriesPage() {
  const categories = await getCategoryTree()

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="font-mono text-sm text-muted-foreground mb-6">
        {"// ─── 分类浏览 ─────────────────────────────────"}
      </h1>
      <CategoriesClient categories={categories} />
    </div>
  )
}
