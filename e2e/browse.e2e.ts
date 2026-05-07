import { test, expect } from "@playwright/test"

test.describe("Browse Skills", () => {
  test("homepage loads with skills", async ({ page }) => {
    await page.goto("/")
    await expect(page).toHaveTitle(/SkillsHub/)
    // 页面应包含 skill 卡片或分类
    const content = await page.textContent("body")
    expect(content).toBeTruthy()
  })

  test("search page works", async ({ page }) => {
    await page.goto("/search?q=agent")
    await expect(page.locator("body")).toContainText(/agent/i)
  })

  test("categories page loads", async ({ page }) => {
    await page.goto("/categories")
    await expect(page.locator("body")).toBeVisible()
  })

  test("rankings page loads", async ({ page }) => {
    await page.goto("/rankings")
    await expect(page.locator("body")).toBeVisible()
  })
})
