import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  back: vi.fn(),
  push: vi.fn(),
  submitRequest: vi.fn(),
  realtime: null as any,
  businessConfig: {} as any,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: mocks.back, push: mocks.push }),
  useParams: () => ({ servicePointId: "sp-a" }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/s/sp-a/waitstaff-request",
}))
vi.mock("@/components/providers/customer-guest-realtime-provider", () => ({
  useCustomerGuestRealtime: () => mocks.realtime,
}))
vi.mock("@/components/providers/guest-public-config-provider", () => ({
  GuestPublicConfigProvider: ({ children }: { children: ReactNode }) => children,
  usePublicBusinessConfig: () => ({ data: mocks.businessConfig, loading: false }),
}))

import WaitstaffRequestPage from "./page"
import { GuestLanguageProvider } from "@/components/providers/guest-language-provider"
import { CustomerThemeProvider } from "@/components/providers/customer-theme-provider"

function setRealtime(sessionValidity: "checking" | "valid" | "expired") {
  mocks.realtime = {
    notifications: { sessionValidity },
    waitstaff: {
      currentRequest: null,
      isSubmitting: false,
      error: null,
      countdown: "",
      expiredSession: false,
      submitRequest: mocks.submitRequest,
    },
  }
}

function renderPage(businessId = "test-business") {
  return render(
    <CustomerThemeProvider businessId={businessId}>
      <GuestLanguageProvider>
        <WaitstaffRequestPage />
      </GuestLanguageProvider>
    </CustomerThemeProvider>,
  )
}

beforeEach(() => {
  mocks.businessConfig = {
    orderingPreferences: { callWaiterEnabled: true },
    brandingAccess: { canUseBranding: false },
    branding: null,
  }
  setRealtime("valid")
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("Request waitstaff page session validity", () => {
  it("preserves the request form for a valid guest session", () => {
    renderPage()

    const requestButton = screen.getByRole("button", { name: "Request Waitstaff" })
    expect((requestButton as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByText("Need assistance?")).toBeTruthy()
  })

  it("shows the shared expiry message and removes the request action", () => {
    setRealtime("expired")
    renderPage()

    expect(screen.getByText("Your table session has expired. Please rescan the QR code.")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Request waiter now" })).toBeNull()
    expect(screen.getByRole("button", { name: "Scan QR code" })).toBeTruthy()
    expect(mocks.submitRequest).not.toHaveBeenCalled()
  })

  it("shows FAQs and hides waiter controls when calls are disabled", () => {
    mocks.businessConfig.orderingPreferences.callWaiterEnabled = false
    renderPage()

    expect(screen.getByRole("heading", { name: "Help & Support" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Frequently Asked Questions" })).toBeTruthy()
    expect(screen.getAllByText(/How do I|How can I|What if I/)).toHaveLength(4)
    expect(screen.queryByRole("button", { name: "Request waiter now" })).toBeNull()
    expect(mocks.submitRequest).not.toHaveBeenCalled()
  })

  it("only selects a supported quick reason until the guest submits the request", async () => {
    const user = userEvent.setup()
    renderPage()

    const billOption = screen.getByRole("button", { name: /Request bill/ })
    await user.click(billOption)

    expect(billOption.getAttribute("aria-pressed")).toBe("true")
    expect(mocks.submitRequest).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Request Waitstaff" }))
    expect(mocks.submitRequest).toHaveBeenCalledWith("Bill request", "sp-a")
  })

  it("uses the same blue acknowledged and green completed surfaces as the menu request card", () => {
    mocks.realtime.waitstaff.currentRequest = { status: "acknowledged", acknowledgedByName: "Sarah" }
    renderPage()
    expect(screen.getByTestId("waitstaff-request-dialog").className).toContain("bg-blue-50")

    cleanup()
    mocks.realtime.waitstaff.currentRequest = { status: "resolved" }
    renderPage()
    expect(screen.getByTestId("waitstaff-request-dialog").className).toContain("bg-emerald-50")
  })

  it.each([
    ["teal business", "business-teal", "#0F766E", "#14B8A6"],
    ["indigo business", "business-indigo", "#4338CA", "#818CF8"],
  ])("uses the existing tenant theme for the %s", (_label, businessId, primaryColor, accentColor) => {
    mocks.businessConfig = {
      orderingPreferences: { callWaiterEnabled: true },
      brandingAccess: { canUseBranding: true },
      branding: { enabled: true, primaryColor, accentColor },
    }
    renderPage(businessId)

    const themeRoot = document.querySelector(".customer-menu-theme") as HTMLDivElement
    const requestButton = screen.getByRole("button", { name: "Request Waitstaff" })
    const assistanceCard = screen.getByTestId("assistance-card")
    const billOption = screen.getByRole("button", { name: /Request bill/ })
    expect(themeRoot.style.getPropertyValue("--brand-primary")).toBe(primaryColor)
    expect(themeRoot.style.getPropertyValue("--brand-gradient-from")).toBe(primaryColor)
    expect(themeRoot.style.getPropertyValue("--brand-gradient-to")).toBe(accentColor)
    expect(requestButton.getAttribute("style")).toContain("var(--brand-gradient-from")
    expect(requestButton.getAttribute("class")).toContain("--brand-text-on-brand")
    expect(assistanceCard.firstElementChild?.getAttribute("style")).toContain("var(--brand-gradient-to")
    expect(billOption.getAttribute("class")).toContain("--brand-primary")
  })

  it("keeps the existing platform color fallback when tenant branding is unavailable", () => {
    renderPage()

    const themeRoot = document.querySelector(".customer-menu-theme")
    const requestButton = screen.getByRole("button", { name: "Request Waitstaff" })
    expect(themeRoot?.getAttribute("data-guest-appearance")).toBe("light")
    expect(requestButton.getAttribute("style")).toContain("var(--brand-gradient-from, var(--color-primary))")
  })

  it("keeps Guest Appearance dark even when merchant colour branding is disabled", () => {
    mocks.businessConfig = {
      orderingPreferences: { callWaiterEnabled: true },
      brandingAccess: { canUseBranding: false },
      branding: { enabled: false, guestAppearance: "dark" },
    }
    renderPage()

    const themeRoot = document.querySelector(".customer-menu-theme")
    expect(themeRoot?.getAttribute("data-guest-appearance")).toBe("dark")
    expect(document.body.getAttribute("data-guest-appearance")).toBe("dark")
  })
})
