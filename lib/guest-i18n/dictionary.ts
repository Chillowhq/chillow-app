export type GuestTranslationDictionary = {
  readonly [key: string]: string | GuestTranslationDictionary
}

function getDictionaryValue(dictionary: GuestTranslationDictionary, key: string): string | GuestTranslationDictionary | undefined {
  return key.split(".").reduce<string | GuestTranslationDictionary | undefined>((value, segment) => {
    if (!value || typeof value === "string") return undefined
    return value[segment]
  }, dictionary)
}

export function flattenTranslationKeys(dictionary: GuestTranslationDictionary, prefix = ""): string[] {
  return Object.entries(dictionary).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === "string" ? [path] : flattenTranslationKeys(value, path)
  })
}

export function getMissingTranslationKeys(
  referenceDictionary: GuestTranslationDictionary,
  candidateDictionary: GuestTranslationDictionary,
): string[] {
  return flattenTranslationKeys(referenceDictionary).filter((key) => typeof getDictionaryValue(candidateDictionary, key) !== "string")
}
