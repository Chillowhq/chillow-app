import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { GuestLanguageProvider, useGuestLanguage } from "@/components/providers/guest-language-provider"
import { clearTableToken, ensureSessionId, saveTableToken } from "@/lib/guest-session"
import { useCustomerNotifications } from "./use-customer-notifications"

const mocks = vi.hoisted(() => ({ get: vi.fn(), options: {} as { onOpen?: () => void; onReconnect?: () => void } }))
vi.mock("@/lib/axios-config", () => ({ apiClient: { get: mocks.get } }))
vi.mock("next/navigation", () => ({ useParams: () => ({ servicePointId: "sp-a" }) }))
vi.mock("./use-event-source", () => ({ useEventSource: (_url: string, _handlers: unknown, options: typeof mocks.options) => { mocks.options = options } }))
function Probe() {
  useCustomerNotifications()
  const { setLanguage } = useGuestLanguage()
  return <><button onClick={() => setLanguage("it")}>Italiano</button><button onClick={() => setLanguage("en")}>English</button></>
}
function SessionValidityProbe() {
  const { sessionValidity } = useCustomerNotifications()
  return <output data-testid="session-validity">{sessionValidity}</output>
}
afterEach(() => { cleanup(); mocks.get.mockReset(); localStorage.clear(); sessionStorage.clear(); vi.restoreAllMocks() })

it("shares confirmed expiry across visit changes and tab-return checks", async () => {
  const now = new Date("2026-12-02T10:00:00.000Z")
  const dateNow = vi.spyOn(Date, "now").mockReturnValue(now.getTime())
  saveTableToken("sp-a", "test-token", new Date(now.getTime() + 1_000).toISOString())

  render(<GuestLanguageProvider><SessionValidityProbe /></GuestLanguageProvider>)
  await screen.findByText("valid")

  dateNow.mockReturnValue(now.getTime() + 2_000)
  fireEvent(document, new Event("visibilitychange"))
  await screen.findByText("expired")

  saveTableToken("sp-a", "replacement-token", new Date(now.getTime() + 60_000).toISOString())
  await screen.findByText("valid")

  clearTableToken("sp-a")
  await screen.findByText("expired")
})

it("keeps language changes independent of snapshots while preserving connection recovery", async () => {
  localStorage.clear(); sessionStorage.clear()
  sessionStorage.setItem("qs_business_id", "business-a")
  ensureSessionId()
  saveTableToken("sp-a", "test-token", new Date(Date.now() + 60000).toISOString())
  mocks.get.mockResolvedValue({ data: [] })
  render(<GuestLanguageProvider><Probe /></GuestLanguageProvider>)
  await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1))
  await act(async () => { mocks.options.onOpen?.() })
  expect(mocks.get).toHaveBeenCalledTimes(2)
  await act(async () => { fireEvent.click(screen.getByText("Italiano")) })
  expect(mocks.get).toHaveBeenCalledTimes(2)
  await act(async () => { mocks.options.onReconnect?.() })
  expect(mocks.get).toHaveBeenCalledTimes(3)
  await act(async () => { fireEvent.click(screen.getByText("English")) })
  expect(mocks.get).toHaveBeenCalledTimes(3)
})
