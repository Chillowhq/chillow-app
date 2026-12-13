import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { KitchenOrderCard } from "@/components/kitchen-order-card"
import { WaiterOrderCard } from "@/components/waitstaff-order-card"

const order = {
  orderId: "ORDER-ALLERGY-1",
  servicePointLabel: "Table 4",
  displayLabel: "Table 4",
  status: "placed" as const,
  orderType: "dine-in" as const,
  items: [{ itemName: "Soup", quantity: 1, notes: "Allergic to mustard. No onions." }],
  allergies: ["Other allergy", "Dairy"],
  notes: "Allergic to mustard. No onions.",
  createdAt: new Date().toISOString(),
}

afterEach(cleanup)

describe("kitchen and waitstaff custom allergy alerts", () => {
  it.each([
    ["kitchen", () => <KitchenOrderCard order={order} onFulfillmentAction={vi.fn()} />],
    ["waitstaff", () => <WaiterOrderCard order={order} onMarkServed={vi.fn(async () => {})} />],
  ])("shows the explicit allergy flag and complete customer note in the %s card", (_role, Card) => {
    const { container } = render(<Card />)
    const card = container.firstElementChild as HTMLElement
    expect(within(card).getByText("ALLERGY ALERT — Other allergy declared")).toBeTruthy()
    expect(within(card).getByText("OTHER ALLERGY DECLARED")).toBeTruthy()
    expect(within(card).getByText("NO DAIRY")).toBeTruthy()
    expect(within(card).getByText("Customer notes")).toBeTruthy()
    expect(within(card).getByText('"Allergic to mustard. No onions."')).toBeTruthy()
  })

  it("keeps ordinary notes labeled as special requests when no allergy flag exists", () => {
    render(<KitchenOrderCard order={{ ...order, allergies: [], notes: "No onions" }} onFulfillmentAction={vi.fn()} />)
    expect(screen.getByText("Special Requests")).toBeTruthy()
    expect(screen.queryByText(/ALLERGY ALERT/)).toBeNull()
  })
})
