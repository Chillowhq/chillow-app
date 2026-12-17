import { describe, expect, it } from "vitest"
import { resolveGuestBrandForeground } from "./guest-branding-colors"

describe("guest merchant branding foreground", () => {
  it("uses a light foreground for dark merchant colors", () => {
    expect(resolveGuestBrandForeground("#111827")).toBe("#FFFFFF")
  })

  it("uses a dark foreground for light merchant colors", () => {
    expect(resolveGuestBrandForeground("#FDE68A")).toBe("#111111")
  })

  it("keeps the default Chillow primary readable", () => {
    expect(resolveGuestBrandForeground("#EA601A")).toBe("#111111")
  })

  it("falls back safely for an invalid merchant value", () => {
    expect(resolveGuestBrandForeground("not-a-color")).toBe("#FFFFFF")
  })
})
