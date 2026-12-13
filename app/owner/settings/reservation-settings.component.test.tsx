import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import SettingsPage from "./page"

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  refresh: vi.fn(),
  setup: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  user: {} as Record<string, any>,
}))

vi.mock("@/lib/axios-config", () => ({ apiClient: { get: mocks.get, patch: mocks.patch }, SESSION_REVOKED_EVENT: "revoked" }))
vi.mock("@/hooks/use-auth-guard", () => ({ useAuthGuard: () => ({ user: mocks.user, refreshUser: mocks.refresh }) }))
vi.mock("@/contexts/SetupProgressContext", () => ({ useSetupProgress: () => ({ refreshSetupProgress: mocks.setup }) }))
vi.mock("@/contexts/BusinessContext", () => ({ useServicePointTerm: () => ({ singular: "Table", plural: "Tables" }) }))
vi.mock("@/components/property-profile/PropertyProfileSettings", () => ({ PropertyProfileSettings: () => null }))
vi.mock("@/components/owner/QrCodeModal", () => ({ QrCodeModal: () => null }))
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }))

const restaurantCapabilities = {
  settings: { sections: ["foodService"] },
  identity: { shell: "restaurant" },
  visibleModules: ["foodService"],
  reservations: { modes: ["timeslot"], primaryMode: "timeslot" },
}
const hotelCapabilities = {
  settings: { sections: ["lodging", "propertyProfile"] },
  identity: { shell: "hotel" },
  visibleModules: ["lodging"],
  reservations: { modes: ["stay"], primaryMode: "stay" },
}

let response: Record<string, any>

beforeEach(() => {
  mocks.user = { role: "owner", businessId: "business-a", capabilities: restaurantCapabilities }
  response = {
    businessId: "business-a",
    name: "Restaurant",
    displayName: "Restaurant",
    businessType: "restaurant",
    address: "1 Marina Road, Valletta, Malta",
    countryCode: "mt",
    currency: "EUR",
    timezone: "Europe/Malta",
    modules: ["foodService"],
    settings: { reservationsEnabled: true, publicReservationModes: [] },
  }
  mocks.get.mockImplementation(async () => ({ data: { ...response } }))
  mocks.patch.mockImplementation(async () => ({ data: { ...response } }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.setPointerCapture = vi.fn()
  Element.prototype.releasePointerCapture = vi.fn()
})

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals() })

async function openPreferences() {
  const user = userEvent.setup({ delay: null })
  render(<SettingsPage />)
  await user.click(await screen.findByRole("tab", { name: "Preferences" }))
  return user
}

describe("reservation settings controls", () => {
  it("shows one effective switch for a single mode and repairs an explicitly empty mode only after interaction", async () => {
    const user = await openPreferences()
    const reservations = screen.getByRole("switch", { name: "Enable reservations" })
    expect(reservations.getAttribute("aria-checked")).toBe("false")
    expect(screen.queryByRole("switch", { name: "Allow public table reservations" })).toBeNull()
    expect(mocks.patch).not.toHaveBeenCalled()

    await user.click(reservations)
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Settings saved successfully!"))

    const preferenceCall = mocks.patch.mock.calls.find(([url]) => url === "/business/settings/ordering-preferences")
    expect(preferenceCall?.[1].settings).toMatchObject({
      reservationsEnabled: true,
      publicReservationModes: ["timeslot"],
    })
  })

  it("keeps hybrid mode values visible but disabled while the global switch is off", async () => {
    mocks.user.capabilities = {
      ...hotelCapabilities,
      visibleModules: ["lodging", "foodService"],
      reservations: { modes: ["stay", "timeslot"], primaryMode: "stay" },
    }
    response = {
      ...response,
      businessType: "hotel",
      modules: ["lodging", "foodService"],
      settings: { reservationsEnabled: false, publicReservationModes: ["stay"] },
    }
    await openPreferences()

    expect(screen.getByText(/disabled globally/i).textContent).toMatch(/disabled globally/i)
    expect(screen.getByRole("switch", { name: "Allow public stay bookings" }).getAttribute("aria-checked")).toBe("true")
    expect(screen.getByRole("switch", { name: "Allow public stay bookings" }).hasAttribute("disabled")).toBe(true)
    expect(screen.getByRole("switch", { name: "Allow public table reservations" }).getAttribute("aria-checked")).toBe("false")
    expect(screen.getByRole("switch", { name: "Allow public table reservations" }).hasAttribute("disabled")).toBe(true)
  })

  it("saves the Food Service module before enabling its table reservation mode", async () => {
    mocks.user.capabilities = hotelCapabilities
    response = {
      ...response,
      businessType: "hotel",
      modules: ["lodging"],
      settings: { reservationsEnabled: true, publicReservationModes: ["stay"] },
    }
    const user = userEvent.setup({ delay: null })
    render(<SettingsPage />)
    await user.click(await screen.findByRole("tab", { name: "Operations" }))
    await user.click(screen.getByRole("switch", { name: "Enable food service" }))
    await user.click(screen.getByRole("tab", { name: "Preferences" }))
    await user.click(await screen.findByRole("switch", { name: "Allow public table reservations" }))
    await user.click(screen.getByRole("button", { name: "Save Changes" }))

    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Settings saved successfully!"))
    const moduleIndex = mocks.patch.mock.calls.findIndex(([url]) => url === "/business/settings/modules")
    const modesIndex = mocks.patch.mock.calls.findIndex(([url]) => url === "/business/settings/ordering-preferences")
    expect(moduleIndex).toBeGreaterThanOrEqual(0)
    expect(moduleIndex).toBeLessThan(modesIndex)
    expect(mocks.patch.mock.calls[modesIndex][1].settings.publicReservationModes).toEqual(["stay", "timeslot"])
  })
})
