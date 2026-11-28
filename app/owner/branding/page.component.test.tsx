import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import BrandingPage from "./page"

const { getMock, patchMock, useAuthContextMock, toastSuccessMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  patchMock: vi.fn(),
  useAuthContextMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}))

vi.mock("@/lib/axios-config", () => ({
  apiClient: {
    get: getMock,
    patch: patchMock,
    post: vi.fn(),
  },
}))

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: useAuthContextMock,
}))

vi.mock("@/components/customer-header", () => ({
  default: () => null,
}))

vi.mock("@/components/owner/billing/ManagePlanModal", () => ({
  default: () => null,
}))

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: toastSuccessMock,
  },
}))

const customBranding = {
  enabled: true,
  logoUrl: "https://images.example/logo.png",
  coverImageUrl: "https://images.example/cover.png",
  primaryColor: "#123456",
  secondaryColor: "#234567",
  accentColor: "#345678",
  backgroundColor: "#456789",
  removeQuickServeBranding: true,
}

const defaultColors = {
  primaryColor: "#EA601A",
  secondaryColor: "#2B304C",
  accentColor: "#FB923C",
  backgroundColor: "#F8F9FA",
}

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverMock)
})

afterAll(() => {
  vi.unstubAllGlobals()
})

function mockGrowthOwner() {
  useAuthContextMock.mockReturnValue({
    user: {
      businessId: "business-1",
      role: "owner",
      entitlements: { advancedBranding: true },
    },
  })
}

function mockBasicOwner() {
  useAuthContextMock.mockReturnValue({
    user: {
      businessId: "business-1",
      role: "owner",
      entitlements: { advancedBranding: false },
    },
  })
}

function mockBrandingResponse(branding = customBranding) {
  getMock.mockResolvedValue({
    data: {
      branding,
      preview: {
        businessName: "Jules Corner",
        currency: "EUR",
        menuItem: null,
      },
    },
  })
}

function colorInput(name: string) {
  return screen.getByRole("textbox", { name }) as HTMLInputElement
}

async function renderBrandingPage() {
  render(<BrandingPage />)
  await waitFor(() => {
    expect(colorInput("Primary color hex value").value).not.toBe("")
  })
}

beforeEach(() => {
  getMock.mockReset()
  patchMock.mockReset()
  useAuthContextMock.mockReset()
  toastSuccessMock.mockReset()
  patchMock.mockResolvedValue({ data: {} })
})

afterEach(cleanup)

describe("BrandingPage restore default colors", () => {
  it("keeps colors unchanged when cancelled and lays the action out responsively", async () => {
    const user = userEvent.setup({ delay: null })
    mockGrowthOwner()
    mockBrandingResponse()
    await renderBrandingPage()

    const restoreButton = screen.getByRole("button", { name: "Restore Default Colors" })
    expect(restoreButton.className).toContain("w-full")
    expect(restoreButton.className).toContain("sm:w-auto")
    expect(restoreButton.parentElement?.className).toContain("sm:flex-row")

    await user.click(restoreButton)
    expect(await screen.findByRole("heading", { name: "Restore Chillow default colors?" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Cancel" }))

    expect(colorInput("Primary color hex value").value).toBe(customBranding.primaryColor)
    expect(colorInput("Secondary color hex value").value).toBe(customBranding.secondaryColor)
    expect(colorInput("Accent color hex value").value).toBe(customBranding.accentColor)
    expect(colorInput("Background color hex value").value).toBe(customBranding.backgroundColor)
    expect(patchMock).not.toHaveBeenCalled()
  })

  it("stages only the canonical default colors, updates the preview, and persists only through Save Changes", async () => {
    const user = userEvent.setup({ delay: null })
    mockGrowthOwner()
    mockBrandingResponse()
    await renderBrandingPage()

    await user.click(screen.getByRole("button", { name: "Restore Default Colors" }))
    await user.click(await screen.findByRole("button", { name: "Restore Colors" }))

    await waitFor(() => {
      expect(colorInput("Primary color hex value").value).toBe(defaultColors.primaryColor)
      expect(colorInput("Secondary color hex value").value).toBe(defaultColors.secondaryColor)
      expect(colorInput("Accent color hex value").value).toBe(defaultColors.accentColor)
      expect(colorInput("Background color hex value").value).toBe(defaultColors.backgroundColor)
    })

    const preview = document.querySelector(".customer-menu-theme") as HTMLDivElement
    expect(preview.style.getPropertyValue("--brand-primary")).toBe(defaultColors.primaryColor)
    expect(preview.style.getPropertyValue("--brand-secondary")).toBe(defaultColors.secondaryColor)
    expect(preview.style.getPropertyValue("--brand-accent")).toBe(defaultColors.accentColor)
    expect(preview.style.getPropertyValue("--brand-background")).toBe(defaultColors.backgroundColor)
    expect(screen.getByAltText("Current business logo").getAttribute("src")).toBe(customBranding.logoUrl)
    expect(screen.getByAltText("Current storefront cover image").getAttribute("src")).toBe(customBranding.coverImageUrl)
    expect(screen.getByRole("switch", { name: "Enable custom branding" }).getAttribute("aria-checked")).toBe("true")
    expect(screen.getByRole("switch", { name: "Remove Chillow branding" }).getAttribute("aria-checked")).toBe("true")
    expect(patchMock).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Save Changes" }))

    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith("/owner/branding", {
        ...customBranding,
        ...defaultColors,
      })
    })
    expect(toastSuccessMock).toHaveBeenCalledWith("Branding saved successfully!")
  })

  it("hydrates restored colors from the saved branding response after refresh", async () => {
    mockGrowthOwner()
    mockBrandingResponse({ ...customBranding, ...defaultColors })
    await renderBrandingPage()

    expect(colorInput("Primary color hex value").value).toBe(defaultColors.primaryColor)
    expect(colorInput("Secondary color hex value").value).toBe(defaultColors.secondaryColor)
    expect(colorInput("Accent color hex value").value).toBe(defaultColors.accentColor)
    expect(colorInput("Background color hex value").value).toBe(defaultColors.backgroundColor)
  })

  it("keeps the restore action and Save Changes unavailable without advanced branding", async () => {
    const user = userEvent.setup({ delay: null })
    mockBasicOwner()
    mockBrandingResponse()
    await renderBrandingPage()

    const restoreButton = screen.getByRole("button", { name: "Restore Default Colors" }) as HTMLButtonElement
    expect(restoreButton.disabled).toBe(true)
    expect((screen.getByRole("button", { name: "Save Changes" }) as HTMLButtonElement).disabled).toBe(true)

    await user.click(restoreButton)
    expect(screen.queryByRole("heading", { name: "Restore Chillow default colors?" })).toBeNull()
    expect(patchMock).not.toHaveBeenCalled()
  })
})
