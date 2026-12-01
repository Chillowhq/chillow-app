import {
  DEFAULT_GUEST_LANGUAGE,
  GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY,
  getAvailableGuestLanguages,
  normalizeGuestLanguageCode,
  type GuestLanguageCode,
  type GuestLanguageDefinition,
} from "./config"

type StorageLike = Pick<Storage, "getItem" | "setItem">

export function readGuestLanguagePreference(storage: StorageLike | null | undefined): string | null {
  try {
    return storage?.getItem(GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY) ?? null
  } catch {
    return null
  }
}

export function writeGuestLanguagePreference(storage: StorageLike | null | undefined, language: GuestLanguageCode): boolean {
  try {
    storage?.setItem(GUEST_LANGUAGE_PREFERENCE_STORAGE_KEY, language)
    return Boolean(storage)
  } catch {
    return false
  }
}

export function resolveGuestLanguage({
  storedLanguage,
  browserLanguages = [],
  availableLanguages = getAvailableGuestLanguages(),
}: {
  storedLanguage?: string | null
  browserLanguages?: readonly string[]
  availableLanguages?: readonly GuestLanguageDefinition[]
}): GuestLanguageCode {
  const allowedCodes = new Set(availableLanguages.map((language) => language.code))
  const candidates = [storedLanguage, ...browserLanguages]

  for (const candidate of candidates) {
    const normalized = normalizeGuestLanguageCode(candidate)
    if (normalized && allowedCodes.has(normalized)) return normalized
  }

  return DEFAULT_GUEST_LANGUAGE
}
