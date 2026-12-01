export const DEFAULT_GUEST_LANGUAGE = "en" as const
export const GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY = "chillow-guest-language"

export type GuestLanguageCode = "en" | "it"
export type GuestTextDirection = "ltr" | "rtl"

export type GuestLanguageDefinition = {
  code: GuestLanguageCode
  locale: string
  nativeName: string
  direction: GuestTextDirection
  dictionary: GuestLanguageCode
  isPubliclySelectable: boolean
  isComplete: boolean
}

export const GUEST_LANGUAGES: readonly GuestLanguageDefinition[] = Object.freeze([
  {
    code: "en",
    locale: "en-US",
    nativeName: "English",
    direction: "ltr",
    dictionary: "en",
    isPubliclySelectable: true,
    isComplete: true,
  },
  {
    code: "it",
    locale: "it-IT",
    nativeName: "Italiano",
    direction: "ltr",
    dictionary: "it",
    // Publish after the required desktop/mobile guest-journey QA is complete.
    isPubliclySelectable: false,
    isComplete: true,
  },
])

export function isGuestLanguageExperimentEnabled() {
  return process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_GUEST_I18N_EXPERIMENTAL === "true"
}

export function getAvailableGuestLanguages(includeDevelopmentLanguages = false) {
  return GUEST_LANGUAGES.filter((language) => includeDevelopmentLanguages || (language.isPubliclySelectable && language.isComplete))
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
