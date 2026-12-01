import i18next from "i18next"
import { DEFAULT_GUEST_LANGUAGE, type GuestLanguageCode } from "./config"
import { guestEnglishDictionary } from "./dictionaries/en"
import { guestItalianDictionary } from "./dictionaries/it"
import { guestSpanishDictionary } from "./dictionaries/es"
import { guestFrenchDictionary } from "./dictionaries/fr"

export const guestI18n = i18next.createInstance()

const guestErrorTranslationKeys: Record<string, string> = {
  SESSION_EXPIRED: "errors.sessionExpired",
}

void guestI18n.init({
  resources: {
    en: { translation: guestEnglishDictionary },
    it: { translation: guestItalianDictionary },
    es: { translation: guestSpanishDictionary },
    fr: { translation: guestFrenchDictionary },
  },
  lng: DEFAULT_GUEST_LANGUAGE,
  fallbackLng: DEFAULT_GUEST_LANGUAGE,
  supportedLngs: ["en", "it", "es", "fr"],
  interpolation: { escapeValue: false },
  returnNull: false,
  initImmediate: false,
})

export function translateGuest(language: GuestLanguageCode, key: string, values: Record<string, string | number> = {}) {
  const translated = guestI18n.t(key, { lng: language, ...values })

  return translated === key
    ? guestI18n.t("errors.unknown", { lng: DEFAULT_GUEST_LANGUAGE })
    : translated
}

export function getGuestErrorTranslationKey(errorCode: string | null | undefined) {
  return errorCode && guestErrorTranslationKeys[errorCode]
    ? guestErrorTranslationKeys[errorCode]
    : "errors.unknown"
}
