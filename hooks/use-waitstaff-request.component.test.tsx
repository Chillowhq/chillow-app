import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { ensureSessionId, getTableToken, saveTableToken } from "@/lib/guest-session"
import { useWaitstaffRequest } from "./use-waitstaff-request"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock("@/lib/axios-config", () => ({ default: { get: mocks.get, post: mocks.post } }))
vi.mock("@/hooks/use-event-source", () => ({ useEventSource: () => undefined }))

function Probe() {
  const { expiredSession } = useWaitstaffRequest({
    businessId: "business-a",
    servicePointId: "sp-a",
  })
  return <output>{expiredSession ? "expired" : "active"}</output>
}

afterEach(() => {
  cleanup()
  mocks.get.mockReset()
  mocks.post.mockReset()
  sessionStorage.clear()
  localStorage.clear()
})

it("clears a revoked guest visit after a waitstaff authorization rejection", async () => {
  ensureSessionId()
  saveTableToken("sp-a", "guest-token", new Date(Date.now() + 60_000).toISOString())
  mocks.get.mockRejectedValue({ response: { status: 403 } })

  render(<Probe />)

  await screen.findByText("expired")
  await waitFor(() => expect(getTableToken("sp-a")).toBeNull())
})

it.each([
  ["WAITER_CALL_DISABLED", "Waiter requests are currently unavailable."],
  ["BUSINESS_CLOSED", "The restaurant is currently closed."],
])("preserves a valid guest visit when waiter requests fail with %s", async (code) => {
  ensureSessionId()
  saveTableToken("sp-a", "guest-token", new Date(Date.now() + 60_000).toISOString())
  mocks.get.mockRejectedValue({ response: { status: 403, data: { code } } })

  render(<Probe />)

  await waitFor(() => expect(mocks.get).toHaveBeenCalled())
  expect(screen.getByText("active")).toBeTruthy()
  expect(getTableToken("sp-a")).toBe("guest-token")
})

function SubmitProbe() {
  const { expiredSession, error, submitRequest } = useWaitstaffRequest({ businessId: "business-a", servicePointId: "sp-a" })
  return <><button onClick={() => void submitRequest("Other reasons", "Table 1")}>send</button><output>{expiredSession ? "expired" : error || "active"}</output></>
}

it.each([
  ["WAITER_CALL_DISABLED", "Waiter requests are currently unavailable."],
  ["BUSINESS_CLOSED", "The restaurant is currently closed."],
])("preserves the QR visit after a rejected waiter request: %s", async (code, message) => {
  ensureSessionId()
  saveTableToken("sp-a", "guest-token", new Date(Date.now() + 60_000).toISOString())
  mocks.get.mockResolvedValue({ data: { calls: [], currentVisitCalls: [] } })
  mocks.post.mockRejectedValue({ response: { status: 403, data: { code } } })

  render(<SubmitProbe />)
  fireEvent.click(screen.getByRole("button", { name: "send" }))

  await screen.findByText(message)
  expect(getTableToken("sp-a")).toBe("guest-token")
  expect(screen.queryByText("expired")).toBeNull()
})
