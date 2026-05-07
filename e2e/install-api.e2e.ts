import { test, expect } from "@playwright/test"

test.describe("Install API", () => {
  test("returns 404 for non-existent skill", async ({ request }) => {
    const res = await request.get("/api/cli/install/nonexistent-author/nonexistent-skill")
    expect(res.status()).toBe(404)
    const body = await res.json()
    expect(body.error).toBeTruthy()
  })

  test("returns 429 on rate limit exceeded", async ({ request }) => {
    // 快速发送超过限制的请求
    const promises = Array.from({ length: 35 }, () =>
      request.get("/api/cli/install/test/test")
    )
    const responses = await Promise.all(promises)
    const statuses = responses.map((r) => r.status())
    // 至少有一个应该是 429
    expect(statuses).toContain(429)
  })

  test("shell installer format returns script", async ({ request }) => {
    // 即使 skill 不存在也应返回错误而非崩溃
    const res = await request.get("/api/cli/install/test/test?format=sh")
    expect([404, 400]).toContain(res.status())
  })
})
