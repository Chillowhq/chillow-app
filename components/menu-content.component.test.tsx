import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { GuestLanguageProvider, useGuestLanguage } from "./providers/guest-language-provider"
import { useCartStore } from "@/store/cart-store"
import MenuCard from "./menu-card"
import CategoryTabs from "./category-tabs"
import MenuTranslationNotice from "./menu-translation-notice"
import ItemDetailSheet from "./item-detail-sheet"
import type { MenuItem } from "@/app/owner/menu/page"

const item: MenuItem = {
  id: "item-a", businessId: "business-a", name: "Chicken", description: "With rice", category: "Chef specials", price: 12.5,
  prepTimeMinutes: 10, imageUrl: "", type: "food", isAvailable: true,
  localized: { language: "it", sourceLanguage: "en", provider: "cloudflare", status: "ready", description: "Con riso", category: "Specialità dello chef" },
}
function Switcher() {
  const { setLanguage } = useGuestLanguage()
  return <><button onClick={() => setLanguage("it")}>Italiano</button><button onClick={() => setLanguage("en")}>English</button></>
}
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => { cleanup(); window.localStorage.clear(); useCartStore.setState({ items: [] }); vi.unstubAllGlobals() })

describe("guest translated menu controls", () => {
  it("quick-add preserves original names while switching translated descriptions", async () => {
    const user = userEvent.setup()
    render(<GuestLanguageProvider includeDevelopmentLanguages><Switcher /><MenuCard item={item} onClick={() => undefined} /></GuestLanguageProvider>)
    await user.click(screen.getByRole("button", { name: "Italiano" }))
    expect(screen.getByText("Chicken").getAttribute("translate")).toBe("no")
    expect(screen.getByText("Con riso").getAttribute("lang")).toBe("it-x-mtfrom-en")
    await user.click(screen.getByRole("button", { name: "Aggiungi Chicken all'ordine" }))
    expect(useCartStore.getState().items[0].name).toBe("Chicken")
    await user.click(screen.getByRole("button", { name: "English" }))
    expect(screen.getByText("Chicken")).toBeTruthy()
    expect(useCartStore.getState().items[0].quantity).toBe(1)
  })
  it.each(["Jollof Rice", "Egusi Soup", "Pounded Yam", "Sushi", "Tiramisu", "Paella", "Fufu"])("keeps %s exactly as entered in English and Italian", async name => {
    const user = userEvent.setup()
    render(<GuestLanguageProvider includeDevelopmentLanguages><Switcher /><MenuCard item={{ ...item, name }} onClick={() => undefined} /></GuestLanguageProvider>)
    expect(screen.getByText(name).textContent).toBe(name)
    await user.click(screen.getByRole("button", { name: "Italiano" }))
    expect(screen.getByText(name).textContent).toBe(name)
    expect(screen.getByText("Con riso")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "English" }))
    expect(screen.getByText(name).textContent).toBe(name)
  })
  it("localized category buttons still select the original category value", async () => {
    const user = userEvent.setup()
    const select = vi.fn()
    render(<GuestLanguageProvider><CategoryTabs categories={["all", "Chef specials"]} activeCategory="Chef specials" onCategoryChange={select} categoryLabels={{ "Chef specials": { text: "Specialità dello chef", lang: "it-x-mtfrom-en" } }} /></GuestLanguageProvider>)
    await user.click(screen.getByRole("button", { name: "Specialità dello chef" }))
    expect(select).toHaveBeenCalledWith("Chef specials")
  })
  it("keeps the draft quantity when translations arrive and adds canonical detail-sheet values", async () => {
    const user = userEvent.setup()
    window.localStorage.setItem("chillow-guest-language", "it")
    const rendered = render(<GuestLanguageProvider includeDevelopmentLanguages><ItemDetailSheet item={{ ...item, localized: undefined }} isOpen onClose={() => undefined} /></GuestLanguageProvider>)
    const increase = await screen.findByRole("button", { name: /Aumenta.*Chicken/ })
    await user.click(increase)
    await user.click(increase)
    rendered.rerender(<GuestLanguageProvider includeDevelopmentLanguages><ItemDetailSheet item={{ ...item }} isOpen onClose={() => undefined} /></GuestLanguageProvider>)
    expect(screen.getByText("3")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Aggiungi al carrello" }))
    expect(useCartStore.getState().items[0]).toMatchObject({ name: "Chicken", description: "With rice", category: "Chef specials", quantity: 3 })
    expect(useCartStore.getState().items[0]).not.toHaveProperty("localized")
  })
  it("offers linked attribution and a machine-translation disclaimer without altering branding", () => {
    render(<GuestLanguageProvider><MenuTranslationNotice /></GuestLanguageProvider>)
    expect(screen.getByRole("link", { name: "About the translation model" }).getAttribute("href")).toBe("https://developers.cloudflare.com/workers-ai/models/m2m100-1.2b/")
    expect(screen.getByText(/have not been professionally reviewed/)).toBeTruthy()
    expect(screen.getByText("Automatic menu translation")).toBeTruthy()
  })
  it("renders a deterministic English source fallback before browser preferences hydrate", () => {
    const html = renderToString(<GuestLanguageProvider includeDevelopmentLanguages><MenuCard item={item} onClick={() => undefined} /></GuestLanguageProvider>)
    expect(html).toContain("Chicken")
    expect(html).not.toContain("Pollo")
  })
})
