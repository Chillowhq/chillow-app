"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { formatDate, formatDateTime, formatNumber, formatPrice, formatTime } from "@/lib/localization"
import {
  DEFAULT_GUEST_LANGUAGE,
  GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY,
  getAvailableGuestLanguages,
  getGuestLanguageDefinition,
  isGuestLanguageExperimentEnabled,
  type GuestLanguageCode,
  type GuestLanguageDefinition,
} from "@/lib/guest-i18n/config"
import { guestI18n, translateGuest } from "@/lib/guest-i18n/i18n"
import {
  readGuestLanguagePreference,
  resolveGuestLanguage,
  writeGuestLanguagePreference,
} from "@/lib/guest-i18n/preference"

type GuestTranslationValues = Record<string, string | number>

type GuestLanguageContextValue = {
  language: GuestLanguageCode
  locale: string
  direction: "ltr" | "rtl"
  availableLanguages: readonly GuestLanguageDefinition[]
  setLanguage: (language: string) => void
  t: (key: string, values?: GuestTranslationValues) => string
  formatPrice: (amount: number, currency?: string) => string
  formatDate: (date: Date | string, timezone?: string) => string
  formatDateTime: (date: Date | string, timezone?: string) => string
  formatTime: (date: Date | string, timezone?: string) => string
  formatNumber: (value: number) => string
}

const GuestLanguageContext = createContext<GuestLanguageContextValue | null>(null)

function browserStorage() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function GuestLanguageProvider({
  children,
  includeDevelopmentLanguages = isGuestLanguageExperimentEnabled(),
}: {
  children: ReactNode
  includeDevelopmentLanguages?: boolean
}) {
  const availableLanguages = useMemo(
    () => getAvailableGuestLanguages(includeDevelopmentLanguages),
    [includeDevelopmentLanguages],
  )
  const [language, setCurrentLanguage] = useState<GuestLanguageCode>(DEFAULT_GUEST_LANGUAGE)

  const activateLanguage = useCallback((candidate: string | null | undefined, persist: boolean) => {
    const nextLanguage = resolveGuestLanguage({
      storedLanguage: candidate,
      availableLanguages,
    })
    setCurrentLanguage(nextLanguage)
    void guestI18n.changeLanguage(nextLanguage)
    if (persist) writeGuestLanguagePreference(browserStorage(), nextLanguage)
  }, [availableLanguages])

  useEffect(() => {
    const storedLanguage = readGuestLanguagePreference(browserStorage())
    const browserLanguages = typeof navigator === "undefined"
      ? []
      : navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
    const nextLanguage = resolveGuestLanguage({ storedLanguage, browserLanguages, availableLanguages })
    setCurrentLanguage(nextLanguage)
    void guestI18n.changeLanguage(nextLanguage)

    const syncLanguageAcrossTabs = (event: StorageEvent) => {
      if (event.key === GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY) {
        activateLanguage(event.newValue, false)
      }
    }
    window.addEventListener("storage", syncLanguageAcrossTabs)
    return () => window.removeEventListener("storage", syncLanguageAcrossTabs)
  }, [activateLanguage, availableLanguages])

  const languageDefinition = getGuestLanguageDefinition(language)

  useEffect(() => {
    const html = document.documentElement
    const previousLanguage = html.lang
    const previousDirection = html.dir
    html.lang = languageDefinition.locale
    html.dir = languageDefinition.direction

    return () => {
      html.lang = previousLanguage
      html.dir = previousDirection
    }
  }, [languageDefinition.direction, languageDefinition.locale])

  const value = useMemo<GuestLanguageContextValue>(() => ({
    language,
    locale: languageDefinition.locale,
    direction: languageDefinition.direction,
    availableLanguages,
    setLanguage: (candidate) => activateLanguage(candidate, true),
    t: (key, values) => translateGuest(language, key, values),
    formatPrice: (amount, currency) => formatPrice(amount, currency, languageDefinition.locale),
    formatDate: (date, timezone) => formatDate(date, timezone, languageDefinition.locale),
    formatDateTime: (date, timezone) => formatDateTime(date, timezone, languageDefinition.locale),
    formatTime: (date, timezone) => formatTime(date, timezone, languageDefinition.locale),
    formatNumber: (number) => formatNumber(number, languageDefinition.locale),
  }), [activateLanguage, availableLanguages, language, languageDefinition.direction, languageDefinition.locale])

  return <GuestLanguageContext.Provider value={value}>{children}</GuestLanguageContext.Provider>
}

export function useGuestLanguage() {
  const context = useOptionalGuestLanguage()
  if (!context) throw new Error("useGuestLanguage must be used within GuestLanguageProvider")
  return context
}

/**
 * Shared guest components are also rendered in a few internal flows. Those
 * callers intentionally keep their existing English copy, while QR routes
 * receive the live guest language from the provider.
 */
export function useOptionalGuestLanguage() {
  return useContext(GuestLanguageContext)
}

export function useGuestTranslation() {
  const context = useOptionalGuestLanguage()
  const defaultLanguage = getGuestLanguageDefinition(DEFAULT_GUEST_LANGUAGE)

  return context ?? {
    language: DEFAULT_GUEST_LANGUAGE,
    locale: defaultLanguage.locale,
    direction: defaultLanguage.direction,
    availableLanguages: getAvailableGuestLanguages(),
    setLanguage: () => undefined,
    t: (key: string, values?: GuestTranslationValues) => translateGuest(DEFAULT_GUEST_LANGUAGE, key, values),
    formatPrice: (amount: number, currency?: string) => formatPrice(amount, currency, defaultLanguage.locale),
    formatDate: (date: Date | string, timezone?: string) => formatDate(date, timezone, defaultLanguage.locale),
    formatDateTime: (date: Date | string, timezone?: string) => formatDateTime(date, timezone, defaultLanguage.locale),
    formatTime: (date: Date | string, timezone?: string) => formatTime(date, timezone, defaultLanguage.locale),
    formatNumber: (number: number) => formatNumber(number, defaultLanguage.locale),
  }
}
