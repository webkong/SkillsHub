import { test, expect } from "@playwright/test"

test.describe("Auth Flow", () => {
  const testEmail = `e2e-${Date.now()}@test.local`
  const testPassword = "TestPass123!"
  const testName = "E2E User"

  test("register a new user", async ({ page }) => {
    await page.goto("/auth/register")
    await expect(page.locator("form")).toBeVisible()

    await page.fill('input[name="name"]', testName)
    await page.fill('input[name="email"]', testEmail)
    await page.fill('input[name="password"]', testPassword)
    await page.click('button[type="submit"]')

    // 注册成功后应跳转到登录页或首页
    await expect(page).toHaveURL(/\/(auth\/login|dashboard)?/)
  })

  test("login with registered user", async ({ page }) => {
    await page.goto("/auth/login")
    await expect(page.locator("form")).toBeVisible()

    await page.fill('input[name="email"]', testEmail)
    await page.fill('input[name="password"]', testPassword)
    await page.click('button[type="submit"]')

    // 登录成功后应跳转到 dashboard
    await page.waitForURL(/\/dashboard/, { timeout: 10000 })
    await expect(page).toHaveURL(/\/dashboard/)
  })
})
