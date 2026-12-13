import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useCartStore } from "@/store/cart-store"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  post: vi.fn(),
  loadConfig: vi.fn(),
  loadMenu: vi.fn(),
  restaurant: null as Record<string, unknown> | null,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, back: mocks.back }),
  useParams: () => ({ servicePointId: "sp-a" }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/lib/axios-config", () => ({
  apiClient: { post: mocks.post },
}))
vi.mock("@/lib/business-info", () => ({
  getBusinessId: () => "business-a",
}))
vi.mock("@/lib/guest-session", () => ({
  ensureSessionId: () => "session-a",
  getTableToken: () => "table-token-a",
  clearTableToken: vi.fn(),
  getJourneyId: () => null,
  saveJourneyForTable: vi.fn(),
}))
vi.mock("@/components/providers/guest-public-config-provider", () => ({
  usePublicBusinessConfig: () => ({
    data: mocks.restaurant,
    load: mocks.loadConfig,
  }),
}))
vi.mock("@/components/providers/guest-menu-provider", () => ({
  useGuestMenu: () => ({ load: mocks.loadMenu }),
}))
vi.mock("@/components/allergy-selector", () => ({
  default: () => null,
  OTHER_ALLERGY_OPTION: "Other allergy",
}))
vi.mock("@/components/order-type-selector", () => ({ default: () => null }))
vi.mock("@/components/tip-selector", () => ({ default: () => null }))

import TableOrderPage from "./page"
import { GuestLanguageProvider } from "@/components/providers/guest-language-provider"

function renderCheckout() {
  return render(
    <GuestLanguageProvider>
      <TableOrderPage />
    </GuestLanguageProvider>,
  )
}

beforeEach(() => {
  mocks.loadConfig.mockResolvedValue({})
  mocks.loadMenu.mockResolvedValue([])
  mocks.post.mockResolvedValue({ data: { sessionUrl: "https://checkout.stripe.test/session" } })
  mocks.restaurant = {
    businessId: "business-a",
    currency: "EUR",
    paymentPreferences: {
      acceptOnlinePayments: true,
      acceptOfflinePayments: true,
    },
    offlinePaymentsAvailable: true,
  }
  useCartStore.setState({
    context: { actor: "customer", businessId: "business-a", servicePointId: "sp-a" },
    orderType: "dine-in",
    items: [
      {
        id: "item-1",
        name: "Fish and chips",
        price: 12.5,
        image: "",
        category: "mains",
        description: "",
        quantity: 1,
        orderCategory: "food",
      },
    ],
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  useCartStore.setState({ items: [], orderType: null, context: null })
  window.localStorage.clear()
})

describe("secure checkout payment methods", () => {
  it("shows four local brand logos above a centered secure payment button on narrow screens", async () => {
    window.innerWidth = 320
    renderCheckout()

    const payButton = await screen.findByRole("button", { name: "Continue to secure payment" })
    expect(payButton.className).toContain("bg-[var(--brand-primary,var(--color-primary))]")
    expect(payButton.querySelector(".text-center")?.textContent).toBe("Continue to secure payment")
    const label = screen.getByText("Pay securely using")
    expect(label.parentElement?.nextElementSibling).toBe(payButton)
    expect(label.parentElement?.className).toContain("flex-wrap")

    const logoGroup = screen.getByRole("group", { name: "Accepted payment methods" })
    const imgs = logoGroup.querySelectorAll("img")
    expect(imgs).toHaveLength(4)
    expect(Array.from(imgs).map((img) => img.getAttribute("src"))).toEqual([
      "/payment-methods/visa.svg",
      "/payment-methods/mastercard.svg",
      "/payment-methods/apple-pay.svg",
      "/payment-methods/google-pay.svg",
    ])
    expect(Array.from(imgs).map((img) => img.getAttribute("alt"))).toEqual([
      "Visa", "Mastercard", "Apple Pay", "Google Pay",
    ])

    await userEvent.click(payButton)
    expect(mocks.post).toHaveBeenCalledWith(
      "/payments/checkout",
      expect.objectContaining({ servicePointId: "sp-a" }),
      expect.any(Object),
    )
  })

  it("preserves selected allergy chips and the trimmed shared note in online QR checkout", async () => {
    useCartStore.setState({ allergies: ["Peanuts", "Other allergy"], specialNotes: "  Allergic to mustard, celery  " })
    renderCheckout()

    await userEvent.click(await screen.findByRole("button", { name: "Continue to secure payment" }))

    expect(mocks.post).toHaveBeenCalledWith(
      "/payments/checkout",
      expect.objectContaining({
        items: [expect.objectContaining({
          allergies: ["Peanuts", "Other allergy"],
          notes: "Allergic to mustard, celery",
        })],
      }),
      expect.any(Object),
    )
  })

  it("preserves the Other allergy flag and shared note in offline QR orders", async () => {
    useCartStore.setState({ allergies: ["Other allergy"], specialNotes: "Allergic to mustard. No onions." })
    renderCheckout()

    await userEvent.click(await screen.findByRole("button", { name: "Place order · Pay with staff" }))

    expect(mocks.post).toHaveBeenCalledWith(
      "/orders",
      expect.objectContaining({
        items: [expect.objectContaining({ allergies: ["Other allergy"], notes: "Allergic to mustard. No onions." })],
      }),
      expect.any(Object),
    )
  })

  it("blocks both checkout channels when Other allergy is selected but left blank", async () => {
    useCartStore.setState({ allergies: ["Other allergy"], specialNotes: "   " })
    renderCheckout()

    await userEvent.click(await screen.findByRole("button", { name: "Continue to secure payment" }))

    expect(mocks.post).not.toHaveBeenCalled()
  })

  it("allows an empty shared note when Other allergy is not selected", async () => {
    useCartStore.setState({ allergies: ["Peanuts"], specialNotes: "" })
    renderCheckout()

    await userEvent.click(await screen.findByRole("button", { name: "Continue to secure payment" }))

    expect(mocks.post).toHaveBeenCalledWith(
      "/payments/checkout",
      expect.objectContaining({
        items: [expect.objectContaining({ allergies: ["Peanuts"], notes: "" })],
      }),
      expect.any(Object),
    )
  })

  it("hides the secure payment button and logos when online card payments are disabled", async () => {
    mocks.restaurant = {
      businessId: "business-a",
      currency: "EUR",
      paymentPreferences: {
        acceptOnlinePayments: false,
        acceptOfflinePayments: true,
      },
      offlinePaymentsAvailable: true,
    }

    renderCheckout()

    await screen.findByRole("button", { name: "Place order · Pay with staff" })
    expect(screen.queryByRole("button", { name: "Continue to secure payment" })).toBeNull()
    expect(document.querySelector('img[src="/payment-methods/visa.svg"]')).toBeNull()
    expect(document.querySelector('img[src="/payment-methods/mastercard.svg"]')).toBeNull()
    expect(document.querySelector('img[src="/payment-methods/apple-pay.svg"]')).toBeNull()
    expect(document.querySelector('img[src="/payment-methods/google-pay.svg"]')).toBeNull()
  })
})
