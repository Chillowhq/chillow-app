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
  isGuestLanguageExperimentEnabled,
} from "@/lib/guest-i18n/config"
import { getMissingTranslationKeys } from "@/lib/guest-i18n/dictionary"
import { guestEnglishDictionary } from "@/lib/guest-i18n/dictionaries/en"
import { guestItalianDictionary } from "@/lib/guest-i18n/dictionaries/it"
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
    <GuestLanguageProvider includeDevelopmentLanguages>
      <GuestLanguageSelector />
      <GuestProbe route={route} />
    </GuestLanguageProvider>,
  )
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_GUEST_I18N_EXPERIMENTAL", "false")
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

  it("switches dictionaries without resetting child state and persists across guest-route rerenders", async () => {
    const user = userEvent.setup({ delay: null })
    const rendered = renderGuestExperience()
    const selector = screen.getByRole("combobox", { name: "Choose guest experience language" })

    await user.click(screen.getByRole("button", { name: "Increase basket state" }))
    await user.click(selector)
    await user.click(screen.getByRole("option", { name: "Italiano" }))

    await waitFor(() => {
      expect(screen.getByTestId("language").textContent).toBe("it")
      expect(screen.getByTestId("navigation-label").textContent).toBe("Carrello")
      expect(screen.getByTestId("plural-label").textContent).toBe("2 articoli")
      expect(window.localStorage.getItem(GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY)).toBe("it")
    })

    rendered.rerender(
      <GuestLanguageProvider includeDevelopmentLanguages>
        <GuestLanguageSelector />
        <GuestProbe route="saved" />
      </GuestLanguageProvider>,
    )
    expect(screen.getByTestId("route").textContent).toBe("saved")
    expect(screen.getByTestId("language").textContent).toBe("it")
    expect(screen.getByTestId("plural-label").textContent).toBe("2 articoli")
  })

  it("keeps English and Italian dictionaries complete, with safe unknown-key fallback", () => {
    const missingItalianKeys = getMissingTranslationKeys(guestEnglishDictionary, guestItalianDictionary)
    expect(getMissingTranslationKeys(guestEnglishDictionary, guestEnglishDictionary)).toEqual([])
    expect(missingItalianKeys).toEqual([])
    expect(translateGuest("it", "orders.loading")).toBe("Caricamento ordini...")
    expect(translateGuest("it", "language.selected", { language: "Italiano" })).toBe("Lingua selezionata: Italiano")
    expect(translateGuest("it", "unknown.key")).toBe("Something went wrong. Please try again.")
    expect(getGuestErrorTranslationKey("SESSION_EXPIRED")).toBe("errors.sessionExpired")
    expect(getGuestErrorTranslationKey("UNKNOWN_ERROR")).toBe("errors.unknown")
  })

  it("resolves valid stored or browser languages safely and tolerates storage failures", () => {
    const developmentLanguages = getAvailableGuestLanguages(true)
    const publicLanguages = getAvailableGuestLanguages(false)
    const brokenStorage = {
      getItem: () => { throw new Error("Storage unavailable") },
      setItem: () => { throw new Error("Storage unavailable") },
    }

    expect(resolveGuestLanguage({ storedLanguage: "it", availableLanguages: developmentLanguages })).toBe("it")
    expect(resolveGuestLanguage({ storedLanguage: "unknown", browserLanguages: ["it-IT"], availableLanguages: developmentLanguages })).toBe("it")
    expect(resolveGuestLanguage({ storedLanguage: "it", availableLanguages: publicLanguages })).toBe("en")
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

  it("keeps Italian experimental until browser QA and remains safe during server rendering", () => {
    expect(getAvailableGuestLanguages(false).map((language) => language.code)).toEqual(["en"])

    const { container } = render(
      <GuestLanguageProvider>
        <GuestLanguageSelector />
      </GuestLanguageProvider>,
    )
    expect(container.querySelector("select")).toBeNull()

    expect(renderToString(
      <GuestLanguageProvider>
        <GuestProbe />
      </GuestLanguageProvider>,
    )).toContain("Basket")
  })

  it("allows the experimental flag locally but never enables it for production users", () => {
    vi.stubEnv("NEXT_PUBLIC_GUEST_I18N_EXPERIMENTAL", "true")
    vi.stubEnv("NODE_ENV", "development")
    expect(isGuestLanguageExperimentEnabled()).toBe(true)
    expect(getAvailableGuestLanguages(isGuestLanguageExperimentEnabled()).map((option) => option.code)).toEqual(["en", "it"])
    vi.stubEnv("NODE_ENV", "production")
    expect(isGuestLanguageExperimentEnabled()).toBe(false)
    expect(getAvailableGuestLanguages(isGuestLanguageExperimentEnabled()).map((option) => option.code)).toEqual(["en"])
  })

  it("preserves interpolation variables in every Italian message", () => {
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
    checkMessages(guestEnglishDictionary, guestItalianDictionary)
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
