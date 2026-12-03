import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import SettingsPage from "./page"

const mocks = vi.hoisted(() => ({
  get: vi.fn(), patch: vi.fn(), refresh: vi.fn(), setup: vi.fn(), success: vi.fn(), error: vi.fn(),
  user: { role: "owner", businessId: "business-a" },
}))
vi.mock("@/lib/axios-config", () => ({ apiClient: { get: mocks.get, patch: mocks.patch }, SESSION_REVOKED_EVENT: "revoked" }))
vi.mock("@/hooks/use-auth-guard", () => ({ useAuthGuard: () => ({ user: mocks.user, refreshUser: mocks.refresh }) }))
vi.mock("@/contexts/SetupProgressContext", () => ({ useSetupProgress: () => ({ refreshSetupProgress: mocks.setup }) }))
vi.mock("@/contexts/BusinessContext", () => ({ useServicePointTerm: () => ({ singular: "Table", plural: "Tables" }) }))
vi.mock("@/components/property-profile/PropertyProfileSettings", () => ({ PropertyProfileSettings: () => null }))
vi.mock("@/components/owner/QrCodeModal", () => ({ QrCodeModal: () => null }))
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }))

const codes = ["en", "it", "fr", "de", "es", "pt", "nl", "el", "ar", "ja", "zh", "ko", "tr", "pl", "uk"]
let saved: Record<string, unknown>
beforeEach(() => {
  mocks.user = { role: "owner", businessId: "business-a" }
  saved = {
    businessId: "business-a",
    name: "Restaurant",
    businessType: "restaurant",
    address: "1 Marina Road, Valletta, Malta",
    countryCode: "mt",
    currency: "EUR",
    timezone: "Europe/Malta",
    language: "de",
    menuSourceLanguage: null,
    menuSourceLanguages: codes,
  }
  mocks.get.mockImplementation(async () => ({ data: { ...saved } }))
  mocks.patch.mockImplementation(async (url: string, body: Record<string, unknown>) => {
    if (url === "/business/settings" && Object.hasOwn(body, "menuSourceLanguage")) saved.menuSourceLanguage = body.menuSourceLanguage
    return { data: { ...saved } }
  })
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.setPointerCapture = vi.fn()
  Element.prototype.releasePointerCapture = vi.fn()
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals() })

async function openSettings() {
  const user = userEvent.setup()
  const view = render(<SettingsPage />)
  await user.click(await screen.findByRole("tab", { name: "Preferences" }))
  return { user, view }
}

describe("business menu source language", () => {
  it("uses the verified address editor and never includes address in the generic settings save", async () => {
    const user = userEvent.setup({ delay: null })
    mocks.get.mockImplementation(async (url: string) => {
      if (url === "/business/property-profile/address-suggestions") {
        return {
          data: {
            suggestions: [{
              placeId: "place_canonical_123",
              text: "41 Triq il-Borg, Birgu, Malta",
              mainText: "41 Triq il-Borg",
              secondaryText: "Birgu, Malta",
            }],
          },
        }
      }
      return { data: { ...saved } }
    })
    mocks.patch.mockImplementation(async (url: string, body: Record<string, unknown>) => {
      if (url === "/business/property-profile/location") {
        expect(body).toEqual({
          addressPlaceId: "place_canonical_123",
          addressSessionToken: expect.any(String),
          countryCode: "mt",
        })
        saved = {
          ...saved,
          address: "41 Triq il-Borg, Birgu, Malta",
          countryCode: "mt",
        }
        return { data: { location: { address: saved.address, countryCode: saved.countryCode } } }
      }
      return { data: { ...saved } }
    })

    render(<SettingsPage />)
    const readOnlyAddress = await screen.findByRole("textbox", { name: "Business address" })
    expect(readOnlyAddress.hasAttribute("readonly")).toBe(true)

    await user.click(screen.getByRole("button", { name: "Change address" }))
    const addressSearch = screen.getByRole("textbox", { name: "Business address" })
    await user.clear(addressSearch)
    await user.type(addressSearch, "41 Triq")
    await user.click(await screen.findByRole("option", { name: /41 Triq il-Borg/i }))
    expect(screen.getByText("Ready to save the selected Google address")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect((screen.getByRole("textbox", { name: "Business address" }) as HTMLInputElement).value).toBe("1 Marina Road, Valletta, Malta")
    expect(mocks.patch).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Change address" }))
    const secondAddressSearch = screen.getByRole("textbox", { name: "Business address" })
    await user.clear(secondAddressSearch)
    await user.type(secondAddressSearch, "41 Triq")
    await user.click(await screen.findByRole("option", { name: /41 Triq il-Borg/i }))

    await user.click(screen.getByRole("button", { name: "Save address" }))
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Business address updated"))
    expect((screen.getByRole("textbox", { name: "Business address" }) as HTMLInputElement).value).toBe(saved.address)

    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Settings saved successfully!"))
    const settingsCall = mocks.patch.mock.calls.find(([url]) => url === "/business/settings")
    expect(settingsCall?.[1]).not.toHaveProperty("address")
  }, 15_000)

  it("does not expose the verified address action to operational managers", async () => {
    mocks.user.role = "manager"
    render(<SettingsPage />)

    await screen.findByRole("tab", { name: "Operations" })
    expect(screen.queryByRole("button", { name: "Change address" })).toBeNull()
  })

  it("shows the null placeholder and only API-provided options without saving an English default", async () => {
    const { user } = await openSettings()
    const select = screen.getByRole("combobox", { name: "Original menu language" })
    expect(select.textContent).toContain("Select a language")
    expect(screen.getByText(/Dish names always remain unchanged/)).toBeTruthy()
    await user.click(select)
    const list = screen.getByRole("listbox")
    expect(within(list).getAllByRole("option")).toHaveLength(codes.length)
    for (const name of ["English", "Italian", "French", "Ukrainian"]) expect(within(list).getByRole("option", { name })).toBeTruthy()
    await user.keyboard("{Escape}")
    expect(mocks.patch).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    await waitFor(() => expect(mocks.success).toHaveBeenCalled())
    expect(mocks.patch).toHaveBeenCalledWith("/business/settings", expect.objectContaining({ menuSourceLanguage: null }))
    expect(saved.language).toBe("de")
  })

  it("saves English through the existing action, disables repeat saves and reloads the saved language", async () => {
    const { user, view } = await openSettings()
    await user.click(screen.getByRole("combobox", { name: "Original menu language" }))
    await user.click(screen.getByRole("option", { name: "English" }))
    expect(mocks.patch).not.toHaveBeenCalled()
    let finish: () => void = () => undefined
    mocks.patch.mockImplementationOnce((_url: string, body: Record<string, unknown>) => new Promise(resolve => {
      finish = () => { saved.menuSourceLanguage = body.menuSourceLanguage; resolve({ data: { ...saved } }) }
    }))
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    expect(screen.getByRole("button", { name: "Save Changes" }).hasAttribute("disabled")).toBe(true)
    expect(screen.getByRole("combobox", { name: "Original menu language" }).hasAttribute("disabled")).toBe(true)
    finish()
    await waitFor(() => expect(mocks.success).toHaveBeenCalled())
    const settingsCalls = mocks.patch.mock.calls.filter(([url]) => url === "/business/settings")
    expect(settingsCalls).toHaveLength(1)
    expect(settingsCalls[0][1].menuSourceLanguage).toBe("en")
    expect(settingsCalls[0][1]).not.toHaveProperty("language")
    view.unmount()
    await openSettings()
    expect(screen.getByRole("combobox", { name: "Original menu language" }).textContent).toContain("English")
  })

  it("loads the persisted value and keeps an edited selection when the API rejects saving", async () => {
    saved.menuSourceLanguage = "it"
    const { user } = await openSettings()
    expect(screen.getByRole("combobox", { name: "Original menu language" }).textContent).toContain("Italian")
    await user.click(screen.getByRole("combobox", { name: "Original menu language" }))
    await user.click(screen.getByRole("option", { name: "French" }))
    mocks.patch.mockRejectedValueOnce({ response: { data: { message: "Unable to save menu language" } } })
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Unable to save menu language"))
    expect(saved.menuSourceLanguage).toBe("it")
    expect(screen.getByRole("combobox", { name: "Original menu language" }).textContent).toContain("French")
    expect(screen.getByRole("button", { name: "Save Changes" }).hasAttribute("disabled")).toBe(false)
  })

  it("does not invent options or overwrite the value when backend metadata is unavailable", async () => {
    delete saved.menuSourceLanguages
    const { user } = await openSettings()
    expect(screen.getByRole("combobox", { name: "Original menu language" }).hasAttribute("disabled")).toBe(true)
    expect(screen.getByRole("status").textContent).toContain("unavailable")
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    await waitFor(() => expect(mocks.success).toHaveBeenCalled())
    expect(mocks.patch.mock.calls.find(([url]) => url === "/business/settings")?.[1]).not.toHaveProperty("menuSourceLanguage")
  })

  it("preserves owner-only settings authorization for operational managers", async () => {
    mocks.user.role = "manager"
    const { user } = await openSettings()
    expect(screen.queryByRole("combobox", { name: "Original menu language" })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    await waitFor(() => expect(mocks.success).toHaveBeenCalled())
    expect(mocks.patch.mock.calls.some(([url]) => url === "/business/settings")).toBe(false)
  })
})
