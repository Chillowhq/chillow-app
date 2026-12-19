import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  submitRequest: vi.fn(),
  refresh: vi.fn(),
  realtime: null as any,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock("@/components/providers/customer-guest-realtime-provider", () => ({
  useCustomerGuestRealtime: () => mocks.realtime,
}))
vi.mock("@/components/guest-waitstaff-request-sheet", () => ({
  default: ({ open }: { open: boolean }) => (
    <div data-testid="waitstaff-request-sheet" data-open={open} />
  ),
}))

import GuestWaitstaffRequestCard from "./guest-waitstaff-request-card"
import { GuestLanguageProvider } from "./providers/guest-language-provider"

function renderCard() {
  return render(
    <GuestLanguageProvider>
      <GuestWaitstaffRequestCard servicePointId="sp-a" servicePointLabel="Table 7" />
    </GuestLanguageProvider>,
  )
}

function setRealtime(sessionValidity: "checking" | "valid" | "expired") {
  mocks.realtime = {
    notifications: {
      isSessionValid: sessionValidity === "valid",
      sessionValidity,
    },
    waitstaff: {
      currentRequest: null,
      status: null,
      countdown: "",
      countdownProgress: null,
      isRecovering: false,
      isSubmitting: false,
      error: null,
      recoveryError: false,
      expiredSession: false,
      submitRequest: mocks.submitRequest,
      refresh: mocks.refresh,
    },
  }
}

beforeEach(() => {
  setRealtime("valid")
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("GuestWaitstaffRequestCard session validity", () => {
  it("keeps the active request action available for a valid table session", async () => {
    const user = userEvent.setup()
    renderCard()

    const card = screen.getByTestId("guest-waitstaff-request-card")
    expect(card.getAttribute("role")).toBe("button")
    expect(card.getAttribute("aria-disabled")).toBeNull()
    expect(screen.getByText("Get assistance at Table 7.")).toBeTruthy()

    await user.click(card)
    expect(screen.getByTestId("waitstaff-request-sheet").getAttribute("data-open")).toBe("true")
  })

  it("shows the confirmed expiry message and disables every interaction", async () => {
    setRealtime("expired")
    const user = userEvent.setup()
    renderCard()

    const card = screen.getByTestId("guest-waitstaff-request-card")
    expect(card.getAttribute("data-state")).toBe("expired")
    expect(card.getAttribute("role")).toBeNull()
    expect(screen.getByRole("button", { name: "Rescan QR code" })).toBeTruthy()
    expect(screen.getByText("Request waitstaff")).toBeTruthy()
    expect(screen.getByText("Your table session has expired. Please rescan the QR code.")).toBeTruthy()

    await user.click(card)
    await user.tab()
    await user.keyboard("{Enter}")
    expect(screen.getByTestId("waitstaff-request-sheet").getAttribute("data-open")).toBe("false")
    expect(mocks.submitRequest).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Rescan QR code" }))
    expect(mocks.push).toHaveBeenCalledWith("/scan")
  })

  it("does not mislabel the initial session check as expiry", () => {
    setRealtime("checking")
    renderCard()

    const card = screen.getByTestId("guest-waitstaff-request-card")
    expect(card.getAttribute("data-state")).toBe("recovering")
    expect(card.getAttribute("aria-disabled")).toBe("true")
    expect(screen.getByText("Please wait a moment.")).toBeTruthy()
    expect(screen.queryByText("Your table session has expired. Please rescan the QR code.")).toBeNull()
  })

  it("closes an open sheet when the shared session state expires and enables a replacement visit", async () => {
    const user = userEvent.setup()
    const view = renderCard()
    await user.click(screen.getByTestId("guest-waitstaff-request-card"))
    expect(screen.getByTestId("waitstaff-request-sheet").getAttribute("data-open")).toBe("true")

    setRealtime("expired")
    view.rerender(
      <GuestLanguageProvider>
        <GuestWaitstaffRequestCard servicePointId="sp-a" servicePointLabel="Table 7" />
      </GuestLanguageProvider>,
    )
    expect(screen.getByTestId("guest-waitstaff-request-card").getAttribute("aria-disabled")).toBe("true")
    expect(screen.getByTestId("waitstaff-request-sheet").getAttribute("data-open")).toBe("false")

    setRealtime("valid")
    view.rerender(
      <GuestLanguageProvider>
        <GuestWaitstaffRequestCard servicePointId="sp-a" servicePointLabel="Table 7" />
      </GuestLanguageProvider>,
    )
    expect(screen.getByTestId("guest-waitstaff-request-card").getAttribute("role")).toBe("button")
  })
})
