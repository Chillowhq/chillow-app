export const DEFAULT_GUEST_LANGUAGE = "en" as const
export const GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY = "chillow-guest-language"

export type GuestLanguageCode = "en" | "it" | "es" | "fr"
export type GuestTextDirection = "ltr" | "rtl"

export type GuestLanguageDefinition = {
  code: GuestLanguageCode
  locale: string
  nativeName: string
  direction: GuestTextDirection
  dictionary: GuestLanguageCode
  isComplete: boolean
}

export const GUEST_LANGUAGES: readonly GuestLanguageDefinition[] = Object.freeze([
  {
    code: "en",
    locale: "en-US",
    nativeName: "English",
    direction: "ltr",
    dictionary: "en",
    isComplete: true,
  },
  {
    code: "it",
    locale: "it-IT",
    nativeName: "Italiano",
    direction: "ltr",
    dictionary: "it",
    isComplete: true,
  },
  {
    code: "es",
    locale: "es-ES",
    nativeName: "Español",
    direction: "ltr",
    dictionary: "es",
    isComplete: true,
  },
  {
    code: "fr",
    locale: "fr-FR",
    nativeName: "Français",
    direction: "ltr",
    dictionary: "fr",
    isComplete: true,
  },
])

export function getAvailableGuestLanguages() {
  return GUEST_LANGUAGES.filter((language) => language.isComplete)
}

export function normalizeGuestLanguageCode(value: string | null | undefined): GuestLanguageCode | null {
  if (!value) return null
  const normalized = value.trim().toLowerCase().split("-")[0]
  return GUEST_LANGUAGES.some((language) => language.code === normalized)
    ? normalized as GuestLanguageCode
    : null
}

export function getGuestLanguageDefinition(code: GuestLanguageCode) {
  return GUEST_LANGUAGES.find((language) => language.code === code) ?? GUEST_LANGUAGES[0]
}
