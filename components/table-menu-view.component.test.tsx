import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import TableMenuView from "./table-menu-view"
import { GuestLanguageProvider, useGuestLanguage } from "./providers/guest-language-provider"
import { useCartStore } from "@/store/cart-store"
import { GuestPublicConfigProvider } from "./providers/guest-public-config-provider"

const mocks = vi.hoisted(() => ({ get: vi.fn(), refresh: vi.fn() }))
vi.mock("@/lib/axios-config", () => ({ apiClient: { get: mocks.get } }))
vi.mock("@/components/providers/customer-guest-realtime-provider", () => ({ useOptionalCustomerGuestRealtime: () => ({ refreshGuestVisit: mocks.refresh }) }))
vi.mock("@/components/providers/customer-theme-provider", () => ({ useCustomerTheme: () => ({ useBranding: false, branding: {} }) }))
vi.mock("next/navigation", () => ({ usePathname: () => "/s/sp-a/menu", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/lib/operating-hours", () => ({ isRestaurantOpen: () => true, getNextOpening: () => null }))
vi.mock("@/components/customer-header", () => ({ default: () => <div>Business header</div> }))
vi.mock("@/components/guest-waitstaff-request-card", () => ({ default: () => null }))
vi.mock("@/components/featured-swiper", () => ({ default: () => null }))

const item = { id: "item-a", businessId: "business-a", name: "Chicken", description: "With rice", category: "Chef specials", price: 12.5, prepTimeMinutes: 10, imageUrl: "", type: "food", isAvailable: true }
const italian = { ...item, localized: { language: "it", sourceLanguage: "en", provider: "cloudflare", status: "ready", description: "Con riso", category: "Specialità dello chef" } }
let resolveItalian: (value: { data: unknown[] }) => void
function Switcher() {
  const { setLanguage } = useGuestLanguage()
  return <><button onClick={() => setLanguage("it")}>Italiano</button><button onClick={() => setLanguage("en")}>English</button></>
}
function renderMenu(view: "menu" | "saved" = "menu") {
  return render(<GuestPublicConfigProvider businessId="business-a"><GuestLanguageProvider includeDevelopmentLanguages><Switcher /><TableMenuView businessId="business-a" servicePointId="sp-a" view={view} /></GuestLanguageProvider></GuestPublicConfigProvider>)
}
beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  useCartStore.setState({ context: { actor: "customer", businessId: "business-a", servicePointId: "sp-a" }, items: [{ id: "item-a", name: "Chicken", description: "With rice", category: "Chef specials", price: 12.5, image: "", quantity: 2, orderCategory: "food" }] })
  mocks.get.mockImplementation((url: string) => {
    if (url.startsWith("/public/")) return Promise.resolve({ data: { businessId: "business-a", businessType: "restaurant", currency: "EUR", menuCategories: ["Chef specials"] } })
    if (url.includes("/popular")) return Promise.resolve({ data: [] })
    if (url.includes("lang=it")) return new Promise(resolve => { resolveItalian = resolve })
    return Promise.resolve({ data: [item] })
  })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); mocks.get.mockReset(); useCartStore.setState({ items: [], context: null }); window.localStorage.clear() })

describe("guest menu language requests", () => {
  it("loads Saved from the canonical resource without requesting popular items", async () => {
    renderMenu("saved")
    await screen.findByRole("heading", { name: /^Saved meals$/ })
    expect(mocks.get.mock.calls.some(([url]) => String(url).includes("/popular"))).toBe(false)
    expect(mocks.get.mock.calls.filter(([url]) => String(url) === "/menu-items?businessId=business-a&audience=guest")).toHaveLength(1)
  })
  it("keeps the canonical menu, basket and session when language reads fail during repeated switches", async () => {
    const standardGet = mocks.get.getMockImplementation()!
    mocks.get.mockImplementation((url: string) => url.includes("lang=")
      ? Promise.reject({ code: "ERR_NETWORK", response: { status: 429 } })
      : standardGet(url))
    window.sessionStorage.setItem("qs_gs_sp-a", "existing-session")
    const user = userEvent.setup()
    renderMenu()
    await screen.findByText("Chicken")
    for (let attempt = 0; attempt < 3; attempt++) {
      await user.click(screen.getByRole("button", { name: "Italiano" }))
      expect(screen.getByText("Chicken")).toBeTruthy()
      await user.click(screen.getByRole("button", { name: "English" }))
    }
    expect(screen.queryByRole("alert")).toBeNull()
    expect(mocks.get.mock.calls.filter(([url]) => String(url) === "/menu-items?businessId=business-a&audience=guest")).toHaveLength(1)
    expect(mocks.get.mock.calls.filter(([url]) => String(url).startsWith("/public/"))).toHaveLength(1)
    expect(useCartStore.getState().items[0]).toMatchObject({ name: "Chicken", quantity: 2, price: 12.5 })
    expect(window.sessionStorage.getItem("qs_gs_sp-a")).toBe("existing-session")
  })

  it("honors Retry-After before one automatic canonical-menu retry", async () => {
    vi.useFakeTimers()
    const standardGet = mocks.get.getMockImplementation()!
    let configReads = 0
    mocks.get.mockImplementation((url: string) => {
      if (url.startsWith("/public/") && ++configReads === 1) return Promise.reject({ response: { status: 429, headers: { "retry-after": "2" } } })
      return standardGet(url)
    })
    await act(async () => { renderMenu() })
    expect(screen.getByText("Menu temporarily busy")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Try again" }).hasAttribute("disabled")).toBe(true)
    await act(async () => { await vi.advanceTimersByTimeAsync(2249) })
    expect(configReads).toBe(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(configReads).toBe(2)
    expect(screen.getByText("Chicken")).toBeTruthy()
    expect(useCartStore.getState().items[0].quantity).toBe(2)
  })

  it("does not retry indefinitely or leave a retry active after unmount", async () => {
    vi.useFakeTimers()
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    mocks.get.mockRejectedValue({ response: { status: 429, headers: { "retry-after": "1" } } })
    let view: ReturnType<typeof renderMenu>
    await act(async () => { view = renderMenu() })
    await act(async () => { await vi.advanceTimersByTimeAsync(1250) })
    expect(screen.getByRole("alert").textContent).toContain("Menu couldn't be loaded")
    expect(mocks.get).toHaveBeenCalledTimes(2)
    await act(async () => { await vi.advanceTimersByTimeAsync(120000) })
    expect(mocks.get).toHaveBeenCalledTimes(2)
    view!.unmount()
    mocks.get.mockClear()
    await act(async () => { view = renderMenu() })
    expect(mocks.get).toHaveBeenCalledTimes(1)
    view!.unmount()
    await act(async () => { await vi.advanceTimersByTimeAsync(120000) })
    expect(mocks.get).toHaveBeenCalledTimes(1)
  })

  it("preserves category selection, search, basket and session while applying localized responses", async () => {
    const user = userEvent.setup()
    window.sessionStorage.setItem("qs_gs_sp-a", "existing-session")
    renderMenu()
    await screen.findByText("Chicken")
    await user.click(screen.getByRole("button", { name: "Chef specials" }))
    await user.type(screen.getByRole("searchbox"), "Con riso")
    await user.click(screen.getByRole("button", { name: "Italiano" }))
    await waitFor(() => expect(mocks.get.mock.calls.some(([url]) => String(url).includes("lang=it"))).toBe(true))
    resolveItalian({ data: [italian] })
    await screen.findByText("Con riso")
    expect(screen.getByText("Chicken")).toBeTruthy()
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("Con riso")
    expect(screen.getByRole("button", { name: "Specialità dello chef" }).getAttribute("aria-pressed")).toBe("true")
    expect(useCartStore.getState().items[0]).toMatchObject({ name: "Chicken", quantity: 2, price: 12.5 })
    expect(window.sessionStorage.getItem("qs_gs_sp-a")).toBe("existing-session")
  })
  it("discards a late Italian response after switching back to English", async () => {
    const user = userEvent.setup()
    renderMenu()
    await screen.findByText("Chicken")
    await user.click(screen.getByRole("button", { name: "Italiano" }))
    await waitFor(() => expect(mocks.get.mock.calls.some(([url]) => String(url).includes("lang=it"))).toBe(true))
    await user.click(screen.getByRole("button", { name: "English" }))
    resolveItalian({ data: [italian] })
    await waitFor(() => expect(screen.queryByText("Con riso")).toBeNull())
    expect(screen.getByText("Chicken")).toBeTruthy()
    expect(useCartStore.getState().items[0].quantity).toBe(2)
  })
})
