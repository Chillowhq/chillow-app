import { afterEach, describe, expect, it } from "vitest"
import { getMenuItemDisplay, menuItemMatchesSearch, mergeMenuTranslations, toCanonicalGuestCartItem } from "./menu-content"
import { useCartStore } from "@/store/cart-store"

const item = {
  id: "item-a", businessId: "business-a", name: "Chicken", description: "With rice", category: "Chef specials",
  price: 12.5, type: "food" as const,
  localized: { language: "it", sourceLanguage: "en", provider: "cloudflare" as const, status: "ready" as const,
    description: "Con riso", category: "Specialità dello chef" },
}

afterEach(() => { useCartStore.setState({ items: [] }) })

describe("translated guest menu presentation", () => {
  it("switches display languages without changing canonical values or financial data", () => {
    expect(getMenuItemDisplay(item, "it")).not.toHaveProperty("name")
    expect(getMenuItemDisplay(item, "it").description).toBe("Con riso")
    expect(getMenuItemDisplay(item, "it").category).toBe("Specialità dello chef")
    expect(getMenuItemDisplay(item, "it").descriptionLang).toBe("it-x-mtfrom-en")
    expect(getMenuItemDisplay(item, "en").description).toBe("With rice")
    expect(item.name).toBe("Chicken")
    expect(item.price).toBe(12.5)
  })
  it("falls back per field for missing, pending or empty translations", () => {
    expect(getMenuItemDisplay({ ...item, localized: undefined }, "it").description).toBe("With rice")
    expect(getMenuItemDisplay({ ...item, localized: { ...item.localized, status: "pending", description: "" } }, "it").description).toBe("With rice")
    expect(getMenuItemDisplay({ ...item, localized: { ...item.localized, description: "" } }, "it").description).toBe("With rice")
  })
  it("searches original names, localized descriptions and custom categories", () => {
    for (const query of ["chicken", "con riso", "with rice", "specialità", "chef specials"]) {
      expect(menuItemMatchesSearch(item, query, "it"), query).toBe(true)
    }
    expect(menuItemMatchesSearch(item, "pizza", "it")).toBe(false)
    expect(item.category).toBe("Chef specials")
  })
  it("projects canonical basket fields and never persists translation metadata", () => {
    const canonical = toCanonicalGuestCartItem(item, 2)
    useCartStore.getState().addItem(canonical)
    expect(useCartStore.getState().items[0]).toMatchObject({ id: "item-a", name: "Chicken", description: "With rice", category: "Chef specials", price: 12.5, quantity: 2 })
    expect(canonical).not.toHaveProperty("localized")
    expect(JSON.stringify(useCartStore.getState().items)).not.toContain("Pollo")
  })
  it("rejects another tenant and rebases edited canonical source separately from display text", () => {
    expect(mergeMenuTranslations([item], [{ ...item, businessId: "business-b" }])[0]).toBe(item)
    const edited = mergeMenuTranslations([item], [{ ...item, name: "New source name", localized: undefined }])[0]
    expect(edited.name).toBe("New source name")
    expect(edited.localized).toBeUndefined()
    const base = { ...item, localized: undefined }
    expect(getMenuItemDisplay(mergeMenuTranslations([base], [item])[0], "it").description).toBe("Con riso")
  })
  it("does not mark original names or empty untranslated content as machine translated", () => {
    const nameOnly = { ...item, description: "", category: "", localized: { ...item.localized, description: "", category: "" } }
    expect(getMenuItemDisplay(nameOnly, "it").translated).toBe(false)
  })
})
