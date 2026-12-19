import { describe, expect, it } from "vitest"
import { getValidatedQrBootstrapPath } from "./qr-capability"

describe("getValidatedQrBootstrapPath", () => {
  const origin = "https://guest.example"

  it("accepts same-origin Chillow bootstrap URLs with a capability", () => {
    expect(getValidatedQrBootstrapPath(
      `${origin}/q/business-a/table-7#c=signed-capability`,
      origin,
    )).toBe("/q/business-a/table-7#c=signed-capability")
  })

  it.each([
    "https://evil.example/q/business-a/table-7#c=capability",
    "/s/table-7/menu?businessId=business-a",
    "/q/business-a/table-7",
    "not a QR URL",
  ])("rejects unsupported QR content: %s", (value) => {
    expect(getValidatedQrBootstrapPath(value, origin)).toBeNull()
  })
})
