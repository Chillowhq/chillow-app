import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  back: vi.fn(),
  push: vi.fn(),
  submitRequest: vi.fn(),
  realtime: null as any,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: mocks.back, push: mocks.push }),
  useParams: () => ({ servicePointId: "sp-a" }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/components/providers/customer-guest-realtime-provider", () => ({
  useCustomerGuestRealtime: () => mocks.realtime,
}))

import WaitstaffRequestPage from "./page"
import { GuestLanguageProvider } from "@/components/providers/guest-language-provider"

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

function renderPage() {
  return render(
    <GuestLanguageProvider>
      <WaitstaffRequestPage />
    </GuestLanguageProvider>,
  )
}

beforeEach(() => setRealtime("valid"))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("Request waitstaff page session validity", () => {
  it("preserves the request form for a valid guest session", () => {
    renderPage()

    const requestButton = screen.getByRole("button", { name: "Request waiter now" })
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
})
