import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { ensureSessionId, getTableToken, saveTableToken } from "@/lib/guest-session"
import { useWaitstaffRequest } from "./use-waitstaff-request"

const mocks = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock("@/lib/axios-config", () => ({ default: { get: mocks.get } }))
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
