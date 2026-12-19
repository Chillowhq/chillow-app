import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/components/providers/customer-theme-provider", () => ({
  useCustomerTheme: () => ({ themeVars: {} }),
}))
vi.mock("@/components/providers/guest-language-provider", () => ({
  useGuestLanguage: () => ({
    t: (key: string) => ({
      "waitstaff.requestWaitstaff": "Request assistance",
      "waitstaff.billPayment": "Request the bill",
      "waitstaff.billDescription": "I would like the bill.",
      "waitstaff.generalAssistance": "General assistance",
      "waitstaff.assistanceDescription": "I need a team member.",
      "waitstaff.somethingElse": "Something else",
      "waitstaff.otherDescription": "Another request.",
      "waitstaff.howCanWeHelp": "How can we help?",
      "waitstaff.sendRequest": "Send request",
      "waitstaff.sendingRequest": "Sending request",
    }[key] ?? key),
  }),
}))

import GuestWaitstaffRequestSheet from "./guest-waitstaff-request-sheet"

afterEach(() => cleanup())

describe("GuestWaitstaffRequestSheet", () => {
  it("uses the shared bottom sheet, selects a reason, submits, and closes", async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const onSelectReason = vi.fn()
    const onSubmit = vi.fn()

    render(
      <GuestWaitstaffRequestSheet
        open
        onOpenChange={onOpenChange}
        servicePointLabel="Table 7"
        selectedReason="Customer neeed Assistance"
        onSelectReason={onSelectReason}
        onSubmit={onSubmit}
        isSubmitting={false}
      />,
    )

    expect(screen.getByRole("dialog")).toBeTruthy()
    expect(screen.getAllByText("Table 7").length).toBe(2)
    await user.click(screen.getByRole("button", { name: /Request the bill/ }))
    expect(onSelectReason).toHaveBeenCalledWith("Bill request")
    await user.click(screen.getByRole("button", { name: "Send request" }))
    expect(onSubmit).toHaveBeenCalledOnce()
    await user.click(screen.getByRole("button", { name: "Close" }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("disables submission while a request is in flight", () => {
    render(
      <GuestWaitstaffRequestSheet
        open
        onOpenChange={vi.fn()}
        servicePointLabel="Room 12"
        selectedReason="Customer neeed Assistance"
        onSelectReason={vi.fn()}
        onSubmit={vi.fn()}
        isSubmitting
      />,
    )

    expect((screen.getByRole("button", { name: "Sending request" }) as HTMLButtonElement).disabled).toBe(true)
  })
})
