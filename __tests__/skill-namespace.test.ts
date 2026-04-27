import { describe, expect, it } from "vitest"
import { normalizeNamespace, validateNamespace } from "@/lib/skill-namespace"

describe("skill namespace helpers", () => {
  it("normalizes personal and group namespace handles", () => {
    expect(normalizeNamespace("@Team Skills")).toBe("team-skills")
    expect(normalizeNamespace("  Alice_Dev  ")).toBe("alice-dev")
  })

  it("rejects invalid and reserved namespaces", () => {
    expect(validateNamespace("ab")).toBeTruthy()
    expect(validateNamespace("1team")).toBeTruthy()
    expect(validateNamespace("api")).toBeTruthy()
    expect(validateNamespace("default")).toBeTruthy()
    expect(validateNamespace("valid-team")).toBeNull()
  })
})
