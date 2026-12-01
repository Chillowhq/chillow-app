import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { useState } from "react"

import GuestLanguageSelector from "@/components/guest-language-selector"
import { GuestLanguageProvider, useGuestLanguage } from "./guest-language-provider"
import {
  DEFAULT_GUEST_LANGUAGE,
  GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY,
  getAvailableGuestLanguages,
} from "@/lib/guest-i18n/config"
import { getMissingTranslationKeys } from "@/lib/guest-i18n/dictionary"
import { guestEnglishDictionary } from "@/lib/guest-i18n/dictionaries/en"
import { guestItalianDictionary } from "@/lib/guest-i18n/dictionaries/it"
import { guestSpanishDictionary } from "@/lib/guest-i18n/dictionaries/es"
import { guestFrenchDictionary } from "@/lib/guest-i18n/dictionaries/fr"
import { getGuestErrorTranslationKey, translateGuest } from "@/lib/guest-i18n/i18n"
import {
  readGuestLanguagePreference,
  resolveGuestLanguage,
  writeGuestLanguagePreference,
} from "@/lib/guest-i18n/preference"
import { formatDate, formatNumber, formatPrice, formatTime } from "@/lib/localization"

function GuestProbe({ route = "menu" }: { route?: string }) {
  const { language, t } = useGuestLanguage()
  const [basketCount, setBasketCount] = useState(1)

  return (
    <div>
      <p data-testid="route">{route}</p>
      <p data-testid="language">{language}</p>
      <p data-testid="navigation-label">{t("navigation.basket")}</p>
      <p data-testid="plural-label">{t("common.items", { count: basketCount })}</p>
      <button type="button" onClick={() => setBasketCount((count) => count + 1)}>Increase basket state</button>
    </div>
  )
}

function renderGuestExperience(route = "menu") {
  return render(
    <GuestLanguageProvider>
      <GuestLanguageSelector />
      <GuestProbe route={route} />
    </GuestLanguageProvider>,
  )
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  HTMLElement.prototype.scrollIntoView = vi.fn()
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false)
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.releasePointerCapture = vi.fn()
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.lang = "en"
  document.documentElement.dir = ""
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("GuestLanguageProvider", () => {
  it("defaults to English, exposes the development selector, and changes document metadata safely", async () => {
    renderGuestExperience()

    expect(screen.getByTestId("language").textContent).toBe(DEFAULT_GUEST_LANGUAGE)
    expect(screen.getByTestId("navigation-label").textContent).toBe("Basket")
    expect(screen.getByRole("combobox", { name: "Choose guest experience language" }).textContent).toContain("English")

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("en-US")
      expect(document.documentElement.dir).toBe("ltr")
    })
  })

  it("switches Spanish and French dictionaries without resetting child state and persists across guest-route rerenders", async () => {
    const user = userEvent.setup({ delay: null })
    const rendered = renderGuestExperience()
    const selector = screen.getByRole("combobox", { name: "Choose guest experience language" })

    await user.click(screen.getByRole("button", { name: "Increase basket state" }))
    await user.click(selector)
    await user.click(screen.getByRole("option", { name: "Español" }))

    await waitFor(() => {
      expect(screen.getByTestId("language").textContent).toBe("es")
      expect(screen.getByTestId("navigation-label").textContent).toBe("Cesta")
      expect(screen.getByTestId("plural-label").textContent).toBe("2 artículos")
      expect(window.localStorage.getItem(GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY)).toBe("es")
    })

    await user.click(selector)
    await user.click(screen.getByRole("option", { name: "Français" }))

    await waitFor(() => {
      expect(screen.getByTestId("language").textContent).toBe("fr")
      expect(screen.getByTestId("navigation-label").textContent).toBe("Panier")
      expect(screen.getByTestId("plural-label").textContent).toBe("2 articles")
      expect(window.localStorage.getItem(GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY)).toBe("fr")
    })

    rendered.rerender(
      <GuestLanguageProvider>
        <GuestLanguageSelector />
        <GuestProbe route="saved" />
      </GuestLanguageProvider>,
    )
    expect(screen.getByTestId("route").textContent).toBe("saved")
    expect(screen.getByTestId("language").textContent).toBe("fr")
    expect(screen.getByTestId("plural-label").textContent).toBe("2 articles")
  })

  it("keeps every guest dictionary complete, with safe unknown-key fallback", () => {
    const dictionaries = [
      ["it", guestItalianDictionary, "Caricamento ordini..."],
      ["es", guestSpanishDictionary, "Cargando tus pedidos..."],
      ["fr", guestFrenchDictionary, "Chargement de vos commandes..."],
    ] as const
    expect(getMissingTranslationKeys(guestEnglishDictionary, guestEnglishDictionary)).toEqual([])
    for (const [language, dictionary, ordersLoading] of dictionaries) {
      expect(getMissingTranslationKeys(guestEnglishDictionary, dictionary)).toEqual([])
      expect(translateGuest(language, "orders.loading")).toBe(ordersLoading)
    }
    expect(translateGuest("it", "language.selected", { language: "Italiano" })).toBe("Lingua selezionata: Italiano")
    expect(translateGuest("es", "language.selected", { language: "Español" })).toBe("Idioma seleccionado: Español")
    expect(translateGuest("fr", "language.selected", { language: "Français" })).toBe("Langue sélectionnée : Français")
    expect(translateGuest("it", "unknown.key")).toBe("Something went wrong. Please try again.")
    expect(getGuestErrorTranslationKey("SESSION_EXPIRED")).toBe("errors.sessionExpired")
    expect(getGuestErrorTranslationKey("UNKNOWN_ERROR")).toBe("errors.unknown")
  })

  it("resolves valid stored or browser languages safely and tolerates storage failures", () => {
    const availableLanguages = getAvailableGuestLanguages()
    const brokenStorage = {
      getItem: () => { throw new Error("Storage unavailable") },
      setItem: () => { throw new Error("Storage unavailable") },
    }

    expect(resolveGuestLanguage({ storedLanguage: "it", availableLanguages })).toBe("it")
    expect(resolveGuestLanguage({ storedLanguage: "es", availableLanguages })).toBe("es")
    expect(resolveGuestLanguage({ storedLanguage: "fr", availableLanguages })).toBe("fr")
    expect(resolveGuestLanguage({ storedLanguage: "unknown", browserLanguages: ["it-IT"], availableLanguages })).toBe("it")
    expect(readGuestLanguagePreference(brokenStorage)).toBeNull()
    expect(writeGuestLanguagePreference(brokenStorage, "it")).toBe(false)
  })

  it("restores a persisted language for a fresh guest journey and synchronizes valid changes from another tab", async () => {
    window.localStorage.setItem(GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY, "it")
    renderGuestExperience()

    await waitFor(() => {
      expect(screen.getByTestId("language").textContent).toBe("it")
      expect(screen.getByTestId("navigation-label").textContent).toBe("Carrello")
    })

    window.dispatchEvent(new StorageEvent("storage", {
      key: GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY,
      newValue: "en",
    }))

    await waitFor(() => {
      expect(screen.getByTestId("language").textContent).toBe("en")
      expect(screen.getByTestId("navigation-label").textContent).toBe("Basket")
    })
  })

  it("exposes all official languages in production and remains safe during server rendering", async () => {
    vi.stubEnv("NODE_ENV", "production")
    expect(getAvailableGuestLanguages().map((language) => language.code)).toEqual(["en", "it", "es", "fr"])

    render(
      <GuestLanguageProvider>
        <GuestLanguageSelector />
      </GuestLanguageProvider>,
    )
    expect(await screen.findByRole("combobox", { name: "Choose guest experience language" })).toBeTruthy()

    expect(renderToString(
      <GuestLanguageProvider>
        <GuestProbe />
      </GuestLanguageProvider>,
    )).toContain("Basket")
  })

  it("exposes all official languages without an experimental environment flag", () => {
    vi.stubEnv("NODE_ENV", "development")
    expect(getAvailableGuestLanguages().map((option) => option.code)).toEqual(["en", "it", "es", "fr"])
    vi.stubEnv("NODE_ENV", "production")
    expect(getAvailableGuestLanguages().map((option) => option.code)).toEqual(["en", "it", "es", "fr"])
  })

  it("preserves interpolation variables in every non-English message", () => {
    function checkMessages(english: Record<string, unknown>, italian: Record<string, unknown>) {
      for (const [key, value] of Object.entries(english)) {
        if (typeof value === "string") {
          const translated = italian[key] as string
          expect(translated.trim().length, key).toBeGreaterThan(0)
          expect(translated.match(/\{\{\w+\}\}/g)?.sort() ?? [], key)
            .toEqual(value.match(/\{\{\w+\}\}/g)?.sort() ?? [])
        } else {
          checkMessages(value as Record<string, unknown>, italian[key] as Record<string, unknown>)
        }
      }
    }
    for (const dictionary of [guestItalianDictionary, guestSpanishDictionary, guestFrenchDictionary]) {
      checkMessages(guestEnglishDictionary, dictionary)
    }
  })

  it("adds opt-in locale presentation without changing money or timezone inputs", () => {
    const moment = new Date("2026-11-28T13:05:00.000Z")

    expect(formatPrice(12.5, "EUR")).toContain("12.50")
    expect(formatPrice(12.5, "EUR", "it-IT")).toContain("12,50")
    expect(formatNumber(1234.5, "it-IT")).toContain(",5")
    expect(formatDate(moment, "UTC", "it-IT")).toContain("2026")
    expect(formatTime(moment, "UTC", "it-IT")).toContain("13:05")
  })
})
