import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import OrderEtaWidget from "./order-eta-widget"
import { ensureSessionId, saveTableToken } from "@/lib/guest-session"

const mocks = vi.hoisted(() => ({ get: vi.fn(), handlers: {} as Record<string, (data: any) => void>, path: "/s/sp-a/menu", point: "sp-a" }))
vi.mock("next/navigation", () => ({
  useParams: () => ({ servicePointId: mocks.point }),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => mocks.path,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/lib/axios-config", () => ({ apiClient: { get: mocks.get } }))
vi.mock("@/components/providers/customer-theme-provider", () => ({ useCustomerTheme: () => ({ branding: {} }) }))
vi.mock("@/components/providers/guest-language-provider", () => ({ useGuestLanguage: () => ({ t: (key: string) => key, formatTime: () => "time" }) }))
vi.mock("@/hooks/use-event-source", () => ({ useEventSource: (_url: string, handlers: typeof mocks.handlers) => { mocks.handlers = handlers } }))
vi.mock("@/hooks/use-floating-widget-position", () => ({ useFloatingWidgetPosition: () => ({ isPositionReady: true, shouldHandleClick: () => true }) }))

const order = () => ({ orderId: "order-a", businessId: "business-a", sessionId: ensureSessionId(), servicePointId: "sp-a", status: "placed", createdAt: new Date().toISOString(), items: [] })
const widget = () => document.querySelector('button[aria-label="orders.status"], button[aria-label="Minimize widget"]')
function visit(token = "token-a") {
  act(() => saveTableToken(mocks.point, token, new Date(Date.now() + 60000).toISOString()))
}
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  sessionStorage.setItem("qs_business_id", "business-a")
  mocks.point = "sp-a"; mocks.path = "/s/sp-a/menu"
  mocks.get.mockReset()
  visit()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })

it("shows an authorized current order and preserves it across guest tabs", async () => {
  mocks.get.mockResolvedValue({ data: [order()] })
  const view = render(<OrderEtaWidget />)
  await screen.findByRole("button", { name: "orders.status" })
  for (const route of ["order", "orders", "menu"]) {
    mocks.path = `/s/sp-a/${route}`
    view.rerender(<OrderEtaWidget />)
    expect(document.querySelector('button[aria-label="orders.status"], button[data-order-id="order-a"]')).toBeTruthy()
  }
})
it("never displays legacy persisted orders while authorization is pending or fails", async () => {
  localStorage.setItem("quickserve_order_eta_orders_business-a_sp-a", JSON.stringify([order()]))
  mocks.get.mockRejectedValue({ response: { status: 403 } })
  vi.spyOn(console, "error").mockImplementation(() => {})
  render(<OrderEtaWidget />)
  await waitFor(() => expect(mocks.get).toHaveBeenCalled())
  expect(widget()).toBeNull()
  expect(localStorage.getItem("quickserve_order_eta_orders_business-a_sp-a")).toBeTruthy()
})
it("isolates a new visit and ignores an earlier delayed response and event", async () => {
  let resolveOld!: (value: any) => void
  mocks.get.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
    .mockResolvedValue({ data: [] })
  render(<OrderEtaWidget />)
  await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1))
  const oldHandlers = mocks.handlers
  visit("token-b")
  await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2))
  await act(async () => { resolveOld({ data: [order()] }); oldHandlers.order_updated({ order: order() }) })
  expect(widget()).toBeNull()
  expect(mocks.get.mock.calls[0][1].signal.aborted).toBe(true)
})
it("clears a visible order when the visit changes or expires", async () => {
  mocks.get.mockResolvedValueOnce({ data: [order()] }).mockResolvedValue({ data: [] })
  render(<OrderEtaWidget />)
  await screen.findByRole("button", { name: "orders.status" })
  visit("token-b")
  expect(widget()).toBeNull()
  act(() => { sessionStorage.removeItem("qs_gs_sp-a"); window.dispatchEvent(new Event("qs:guest-visit-changed")) })
  expect(widget()).toBeNull()
})
it("fails closed on network error and isolates a business change", async () => {
  mocks.get.mockResolvedValueOnce({ data: [order()] }).mockRejectedValue({ code: "ERR_NETWORK" })
  vi.spyOn(console, "error").mockImplementation(() => {})
  render(<OrderEtaWidget />)
  await screen.findByRole("button", { name: "orders.status" })
  act(() => { sessionStorage.setItem("qs_business_id", "business-b"); window.dispatchEvent(new Event("qs:guest-visit-changed")) })
  await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2))
  expect(widget()).toBeNull()
})

it("hides a widget when its actual expiry time is reached", async () => {
  vi.useFakeTimers()
  mocks.get.mockResolvedValue({ data: [order()] })
  await act(async () => { render(<OrderEtaWidget />) })
  expect(widget()).toBeTruthy()
  await act(async () => { await vi.advanceTimersByTimeAsync(61000) })
  expect(widget()).toBeNull()
})

it("rejects snapshots for another tenant or service point even on the same device", async () => {
  mocks.get.mockResolvedValue({ data: [
    { ...order(), businessId: "business-b" },
    { ...order(), servicePointId: "sp-b" },
  ] })
  render(<OrderEtaWidget />)
  await waitFor(() => expect(mocks.get).toHaveBeenCalled())
  expect(widget()).toBeNull()
})

it("renders the expanded countdown ring without duplicate order status labels", async () => {
  const readyAt = new Date(Date.now() + 73_000).toISOString()
  mocks.get.mockResolvedValue({
    data: [
      {
        ...order(),
        status: "in_progress",
        customerProgress: {
          globalStatus: "in_progress",
          headline: "Your order is being prepared.",
          secondaryMessage: null,
          etaMode: "overall",
          estimatedReadyAt: readyAt,
          estimateStartedAt: new Date(Date.now() - 10_000).toISOString(),
          etaState: "active",
          stationContext: {
            food: {
              required: true,
              state: "preparing",
              estimatedReadyAt: readyAt,
              estimateStartedAt: new Date(Date.now() - 10_000).toISOString(),
              etaState: "active",
            },
            drinks: {
              required: false,
              state: "not_required",
              estimatedReadyAt: null,
              estimateStartedAt: null,
              etaState: "none",
            },
          },
        },
      },
    ],
  })

  render(<OrderEtaWidget />)
  const toggleButton = await screen.findByRole("button", { name: "orders.status" })
  fireEvent.click(toggleButton)

  await screen.findByRole("button", { name: "Minimize widget" })
  expect(screen.getAllByText("orders.status")).toHaveLength(1)
  expect(screen.queryByText("orders.progress")).toBeNull()
  expect(screen.getAllByText(/^\d{2}:\d{2}$/).length).toBeGreaterThanOrEqual(1)
})
