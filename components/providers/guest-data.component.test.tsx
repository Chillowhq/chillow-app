import { StrictMode, useEffect } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { GuestPublicConfigProvider, usePublicBusinessConfig } from "./guest-public-config-provider"
import { GuestMenuProvider, useGuestMenu } from "./guest-menu-provider"
import { GuestLanguageProvider, useGuestLanguage } from "./guest-language-provider"

const mocks = vi.hoisted(() => ({ get: vi.fn(), path: "/s/sp/menu" }))
vi.mock("@/lib/axios-config", () => ({ apiClient: { get: mocks.get } }))
vi.mock("next/navigation", () => ({ usePathname: () => mocks.path, useSearchParams: () => new URLSearchParams() }))
const meal = { id: "meal", businessId: "business-a", name: "Jollof Rice", description: "Rice dish", category: "Chef specials", type: "food", price: 12, imageUrl: "", isAvailable: true }
function Probe({ id = "a" }) {
  const config = usePublicBusinessConfig()
  const menu = useGuestMenu()
  const { load: loadConfig } = config
  const { load: loadMenu } = menu
  const path = mocks.path
  const { setLanguage } = useGuestLanguage()
  useEffect(() => { void loadConfig().then(data => data.orderingPreferences?.qrOrderingEnabled === false ? [] : loadMenu()).catch(() => {}) }, [loadConfig, loadMenu, path])
  return <section data-testid={id}>
    <span>{config.data?.name}</span><span>{config.error ? "failed" : ""}</span>
    <span>{menu.items.map(item => `${item.name}/${item.price}/${item.description}/${item.localized?.description || "source"}`).join(",")}</span>
    <button onClick={() => void config.load().catch(() => {})}>config</button>
    <button onClick={() => { config.invalidate(); void config.load().catch(() => {}) }}>refresh config</button>
    <button onClick={() => { menu.invalidate(); void menu.load().catch(() => {}) }}>refresh menu</button>
    <button onClick={() => void menu.loadPopular().catch(() => {})}>popular</button>
    <button onClick={() => setLanguage("it")}>Italiano</button><button onClick={() => setLanguage("en")}>English</button>
  </section>
}
function Tree({ businessId = "business-a", duplicate = false }) {
  return <StrictMode><GuestPublicConfigProvider businessId={businessId}><GuestLanguageProvider includeDevelopmentLanguages><GuestMenuProvider><Probe />{duplicate && <Probe id="b" />}</GuestMenuProvider></GuestLanguageProvider></GuestPublicConfigProvider></StrictMode>
}
const calls = (part: string) => mocks.get.mock.calls.filter(([url]) => String(url).includes(part))
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); mocks.path = "/s/sp/menu"; mocks.get.mockReset()
  mocks.get.mockImplementation((url: string) => Promise.resolve({ data: url.startsWith("/public")
    ? { businessId: "business-a", name: "Business A", menuSourceLanguage: "en" }
    : url.includes("/popular") ? [] : [meal] }))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

it("deduplicates Strict Mode and simultaneous consumers and reuses data across tabs", async () => {
  const view = render(<Tree duplicate />)
  await waitFor(() => expect(screen.getAllByText(/Jollof Rice/)).toHaveLength(2))
  for (const route of ["saved", "order", "orders", "menu"]) {
    mocks.path = `/s/sp/${route}`; view.rerender(<Tree duplicate />)
    await act(async () => {})
  }
  expect(calls("/public")).toHaveLength(1)
  expect(calls("/menu-items")).toHaveLength(1)
  expect(calls("popular")).toHaveLength(0)
  expect(calls("lang=")).toHaveLength(0)
  expect(calls("/menu-items")[0][0]).toContain("audience=guest")
})
it("retries failed configuration without caching failure", async () => {
  const standard = mocks.get.getMockImplementation()!
  mocks.get.mockRejectedValueOnce(new Error("offline")).mockImplementation(standard)
  render(<Tree />)
  await screen.findByText("failed")
  fireEvent.click(screen.getByText("config", { selector: "button" }))
  await screen.findByText("Business A")
  expect(calls("/public")).toHaveLength(2)
})
it("invalidates configuration and menu independently and honors bounded freshness", async () => {
  const now = Date.now()
  const clock = vi.spyOn(Date, "now").mockReturnValue(now)
  const view = render(<Tree />)
  await screen.findByText(/Jollof Rice/)
  fireEvent.click(screen.getByText("refresh config"))
  await waitFor(() => expect(calls("/public")).toHaveLength(2))
  expect(calls("/menu-items")).toHaveLength(1)
  clock.mockReturnValue(now + 31000)
  mocks.path = "/s/sp/order"; view.rerender(<Tree />)
  await waitFor(() => expect(calls("/menu-items")).toHaveLength(2))
  expect(calls("/public")).toHaveLength(2)
  clock.mockReturnValue(now + 61000)
  mocks.path = "/s/sp/orders"; view.rerender(<Tree />)
  await waitFor(() => expect(calls("/public")).toHaveLength(3))
})
it("resets immediately on business change and discards an earlier response", async () => {
  let resolveOld!: (value: any) => void
  mocks.get.mockImplementation((url: string) => url.includes("business-a") ? new Promise(resolve => { resolveOld = resolve }) : Promise.resolve({ data: url.startsWith("/public") ? { businessId: "business-b", name: "Business B", menuSourceLanguage: null } : [] }))
  const view = render(<Tree />)
  view.rerender(<Tree businessId="business-b" />)
  await screen.findByText("Business B")
  await act(async () => { resolveOld({ data: { businessId: "business-a", name: "Business A" } }) })
  expect(screen.queryByText("Business A")).toBeNull()
})
it("fetches popular only on demand and coalesces simultaneous requests", async () => {
  render(<Tree duplicate />)
  await waitFor(() => expect(calls("/menu-items")).toHaveLength(1))
  expect(calls("popular")).toHaveLength(0)
  await act(async () => { screen.getAllByText("popular").forEach(button => fireEvent.click(button)) })
  expect(calls("popular")).toHaveLength(1)
  fireEvent.click(screen.getAllByText("popular")[0])
  expect(calls("popular")).toHaveLength(1)
})
it("does not load menu or popular data when QR ordering is disabled", async () => {
  mocks.get.mockResolvedValue({ data: { businessId: "business-a", orderingPreferences: { qrOrderingEnabled: false } } })
  render(<Tree />)
  await act(async () => {})
  expect(calls("/menu-items")).toHaveLength(0)
})
it("keeps pending polling across navigation and reuses a ready Italian overlay", async () => {
  vi.useFakeTimers()
  const standard = mocks.get.getMockImplementation()!
  let count = 0
  mocks.get.mockImplementation((url: string) => url.includes("lang=it") ? Promise.resolve({ data: [{ ...meal, localized: { provider: "cloudflare", language: "it", sourceLanguage: "en", status: ++count === 1 ? "pending" : "ready", description: count > 1 ? "Piatto di riso" : undefined } }] }) : standard(url))
  let view!: ReturnType<typeof render>
  await act(async () => { view = render(<Tree />) })
  await act(async () => { fireEvent.click(screen.getByText("Italiano")) })
  mocks.path = "/s/sp/saved"; view.rerender(<Tree />)
  await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
  expect(calls("lang=it")).toHaveLength(2)
  expect(screen.getByText(/Jollof Rice\/12\/Rice dish\/Piatto di riso/)).toBeTruthy()
  await act(async () => { fireEvent.click(screen.getByText("English")) })
  await act(async () => { fireEvent.click(screen.getByText("Italiano")) })
  expect(calls("lang=it")).toHaveLength(2)
  expect(calls("orders/current")).toHaveLength(0)
})

it("rejects obsolete language responses and recovers from a failed menu request", async () => {
  let resolveItalian!: (value: any) => void
  const standard = mocks.get.getMockImplementation()!
  let firstMenu = true
  mocks.get.mockImplementation((url: string) => {
    if (url.includes("lang=it")) return new Promise(resolve => { resolveItalian = resolve })
    if (url.startsWith("/menu-items") && firstMenu) { firstMenu = false; return Promise.reject(new Error("offline")) }
    return standard(url)
  })
  render(<Tree />)
  await screen.findByText("Business A")
  fireEvent.click(screen.getByText("refresh menu"))
  await screen.findByText(/Jollof Rice/)
  await act(async () => { fireEvent.click(screen.getByText("Italiano")) })
  await act(async () => { fireEvent.click(screen.getByText("English")) })
  await act(async () => { resolveItalian({ data: [{ ...meal, name: "Translated name", localized: { provider: "cloudflare", language: "it", status: "ready", description: "Late text" } }] }) })
  expect(screen.queryByText(/Late text|Translated name/)).toBeNull()
  expect(screen.getByText(/Jollof Rice/)).toBeTruthy()
})

it("invalidates an in-flight menu response without allowing it to overwrite newer data", async () => {
  let old!: (value: any) => void
  const standard = mocks.get.getMockImplementation()!
  let menus = 0
  mocks.get.mockImplementation((url: string) => {
    if (!url.startsWith("/menu-items")) return standard(url)
    if (++menus === 1) return new Promise(resolve => { old = resolve })
    return Promise.resolve({ data: [{ ...meal, price: 18 }] })
  })
  render(<Tree />)
  await waitFor(() => expect(menus).toBe(1))
  fireEvent.click(screen.getByText("refresh menu"))
  await screen.findByText(/Jollof Rice\/18/)
  await act(async () => { old({ data: [meal] }) })
  expect(screen.queryByText(/Jollof Rice\/12/)).toBeNull()
})
it("skips unset source language and isolates menu edits and current prices", async () => {
  let price = 12
  let text = "Rice dish"
  mocks.get.mockImplementation((url: string) => Promise.resolve({ data: url.startsWith("/public") ? { businessId: "business-a", menuSourceLanguage: null } : [{ ...meal, price, description: text, isAvailable: price === 12 }] }))
  render(<Tree />)
  await screen.findByText(/Jollof Rice\/12/)
  fireEvent.click(screen.getByText("Italiano"))
  expect(calls("lang=")).toHaveLength(0)
  price = 15; text = "Updated recipe"
  fireEvent.click(screen.getByText("refresh menu"))
  await screen.findByText(/Jollof Rice\/15\/Updated recipe/)
})
