import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import AllergySelector from "@/components/allergy-selector"
import { GuestLanguageProvider } from "@/components/providers/guest-language-provider"
import { useCartStore } from "@/store/cart-store"

function renderSelector() {
  return render(
    <GuestLanguageProvider>
      <AllergySelector />
    </GuestLanguageProvider>,
  )
}

beforeEach(() => {
  useCartStore.setState({ allergies: [], specialNotes: "" })
})

afterEach(() => {
  cleanup()
  useCartStore.setState({ allergies: [], specialNotes: "" })
  window.localStorage.clear()
})

describe("guest checkout allergy selection", () => {
  it("keeps one shared textarea optional by default and required while Other allergy is selected", async () => {
    const user = userEvent.setup()
    renderSelector()

    await user.click(screen.getByRole("button", { name: /Special instructions/ }))
    expect(screen.getByText("Do you have any food allergies?")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Peanuts" })).toBeTruthy()
    const field = screen.getByRole("textbox", { name: "Other allergies or special requests" }) as HTMLTextAreaElement
    expect(field.required).toBe(false)
    expect(field.placeholder).toBe("e.g. Allergic to mustard, no onions, extra sauce...")
    expect(screen.getByText("0 of 150 characters used")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Other allergy" }))
    expect(field.required).toBe(true)
    expect(screen.getByRole("alert").textContent).toBe("Please specify your other allergy.")

    await user.type(field, "  Allergic to mustard, no onions, extra sauce.  ")
    expect(useCartStore.getState().specialNotes).toBe("  Allergic to mustard, no onions, extra sauce.  ")
    expect(screen.getByText(`${useCartStore.getState().specialNotes.length} of 150 characters used`)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Other allergy" }))
    expect(field.required).toBe(false)
    expect(useCartStore.getState().allergies).not.toContain("Other allergy")
    expect(useCartStore.getState().specialNotes).toContain("Allergic to mustard")
  })

  it("enforces the shared field 150-character limit and retains predefined allergy choices", async () => {
    const user = userEvent.setup()
    renderSelector()
    await user.click(screen.getByRole("button", { name: /Special instructions/ }))
    const field = screen.getByRole("textbox", { name: "Other allergies or special requests" }) as HTMLTextAreaElement
    await user.click(screen.getByRole("button", { name: "Peanuts" }))
    await user.click(screen.getByRole("button", { name: "Dairy" }))
    expect(useCartStore.getState().allergies).toEqual(["Peanuts", "Dairy"])
    fireEvent.change(field, { target: { value: "a".repeat(151) } })
    expect(field.value).toHaveLength(150)
    expect(screen.getByText("150 of 150 characters used")).toBeTruthy()
  })
})
