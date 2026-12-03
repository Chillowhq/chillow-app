import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  isSessionValid: true,
  sessionValidity: "valid" as "checking" | "valid" | "expired",
}))

vi.mock("next/navigation", () => ({
  useParams: () => ({ servicePointId: "sp-a" }),
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock("@/lib/business-info", () => ({ getBusinessId: () => "business-a" }))
vi.mock("@/lib/axios-config", () => ({
  apiClient: { get: vi.fn().mockResolvedValue({ data: {} }) },
}))
vi.mock("@/lib/operating-hours", () => ({ isRestaurantOpen: () => true }))
vi.mock("@/components/providers/customer-theme-provider", () => ({
  useCustomerTheme: () => ({ themeVars: {} }),
}))
vi.mock("@/components/providers/guest-public-config-provider", () => ({
  usePublicBusinessConfig: () => ({ data: { businessId: "business-a" } }),
}))
vi.mock("@/components/providers/customer-guest-realtime-provider", () => ({
  useCustomerGuestRealtime: () => ({
    notifications: {
      notifications: [{ id: "notification-a", isRead: false, timestamp: Date.now(), data: { eventType: "ORDER_PLACED" } }],
      unreadCount: 1,
      isSessionValid: mocks.isSessionValid,
      sessionValidity: mocks.sessionValidity,
      markAsRead: mocks.markAsRead,
      markAllAsRead: mocks.markAllAsRead,
      feedbackOrder: null,
      setFeedbackOrder: vi.fn(),
    },
  }),
}))

import MenuButton from "./menu-button"
import { GuestLanguageProvider, useGuestLanguage } from "./providers/guest-language-provider"

function GuestStateProbe() {
  const [count, setCount] = useState(1)
  const { t } = useGuestLanguage()
  return <button onClick={() => setCount(count + 1)}>{t("navigation.basket")}: {count}</button>
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  HTMLElement.prototype.scrollIntoView = vi.fn()
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false)
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.localStorage.clear()
  window.sessionStorage.clear()
  mocks.isSessionValid = true
  mocks.sessionValidity = "valid"
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe("guest quick-access language option", () => {
  it("shows the same disabled expiry state as the main waitstaff card", async () => {
    mocks.isSessionValid = false
    mocks.sessionValidity = "expired"
    const user = userEvent.setup()
    render(<GuestLanguageProvider><MenuButton /></GuestLanguageProvider>)
    await user.click(screen.getByRole("button", { name: /Menu and notifications/ }))

    const waitstaff = screen.getByTestId("guest-utility-waitstaff")
    expect((within(waitstaff).getByRole("button") as HTMLButtonElement).disabled).toBe(true)
    expect(within(waitstaff).getByText("Your table session has expired. Please rescan the QR code.")).toBeTruthy()
    expect(within(waitstaff).queryByRole("link")).toBeNull()
  })

  it("shows Language after Recent Notifications with all official languages", async () => {
    const user = userEvent.setup()
    render(<GuestLanguageProvider><MenuButton /></GuestLanguageProvider>)
    await user.click(screen.getByRole("button", { name: /Menu and notifications/ }))

    const row = screen.getByTestId("guest-utility-language")
    expect(within(row).getByText("Language")).toBeTruthy()
    expect(within(row).getByText("English", { selector: "span" })).toBeTruthy()
    expect(screen.getByTestId("guest-utility-notifications").compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole("combobox")).toHaveLength(1)
    await user.click(row)
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["English", "Italiano", "Español", "Français"])
    expect(screen.getByRole("option", { name: "English" }).getAttribute("aria-selected")).toBe("true")
    await user.keyboard("{Escape}")
    expect(screen.getByRole("link", { name: /Request waitstaff/ }).getAttribute("href")).toBe("/s/sp-a/waitstaff-request")
    expect(screen.getByRole("link", { name: /Your orders/ }).getAttribute("href")).toBe("/s/sp-a/orders")

    await user.click(screen.getByTestId("guest-utility-notifications"))
    expect(mocks.markAllAsRead).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Mark all as read" }))
    expect(mocks.markAllAsRead).toHaveBeenCalledOnce()
  })

  it("switches official languages immediately without resetting guest state", async () => {
    const user = userEvent.setup()
    window.sessionStorage.setItem("qs_gs_sp-a", "existing-session")
    window.localStorage.setItem("quickserve-cart", "existing-basket")
    render(
      <GuestLanguageProvider>
        <GuestStateProbe />
        <MenuButton />
      </GuestLanguageProvider>,
    )
    await user.click(screen.getByRole("button", { name: "Basket: 1" }))
    await user.click(screen.getByRole("button", { name: /Menu and notifications/ }))
    await user.click(screen.getByRole("combobox"))
    const list = screen.getByRole("listbox")
    expect(screen.getByTestId("guest-utility-language").contains(list)).toBe(false)
    expect(screen.getByTestId("guest-utility-notifications").closest('[data-slot="popover-content"]')?.contains(list)).toBe(false)
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["English", "Italiano", "Español", "Français"])
    await user.click(screen.getByRole("option", { name: "Italiano" }))

    expect(screen.getByRole("button", { name: "Carrello: 2" })).toBeTruthy()
    expect(within(screen.getByTestId("guest-utility-language")).getByText("Lingua")).toBeTruthy()
    expect(window.localStorage.getItem("chillow-guest-language")).toBe("it")
    expect(window.localStorage.getItem("quickserve-cart")).toBe("existing-basket")
    expect(window.sessionStorage.getItem("qs_gs_sp-a")).toBe("existing-session")
    expect(mocks.push).not.toHaveBeenCalled()
    expect(mocks.markAsRead).not.toHaveBeenCalled()
    expect(mocks.markAllAsRead).not.toHaveBeenCalled()

    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: /Menu e notifiche/ }))
    expect(screen.getByRole("combobox").textContent).toContain("Italiano")
    await user.click(screen.getByRole("combobox"))
    expect(screen.getByRole("option", { name: "Italiano" }).getAttribute("aria-selected")).toBe("true")
    await user.click(screen.getByRole("option", { name: "English" }))
    expect(screen.getByRole("button", { name: "Basket: 2" })).toBeTruthy()
    expect(window.localStorage.getItem("chillow-guest-language")).toBe("en")
    expect(window.localStorage.getItem("quickserve-cart")).toBe("existing-basket")
    expect(window.sessionStorage.getItem("qs_gs_sp-a")).toBe("existing-session")
  })
})
