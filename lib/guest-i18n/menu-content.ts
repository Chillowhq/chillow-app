import type { CartItem } from "@/store/cart-store"
import { getMenuImageSrc } from "@/lib/menu-image"

export interface LocalizedMenuContent {
  language: string
  sourceLanguage: string
  provider: "cloudflare"
  status: "ready" | "pending" | "unavailable"
  description?: string
  category?: string
}

interface MenuTextItem {
  id?: string
  _id?: string
  businessId: string
  name: string
  description: string
  category: string
  localized?: LocalizedMenuContent
}

export function getMenuItemDisplay(item: MenuTextItem, language: string) {
  const localized = item.localized?.language === language && item.localized.provider === "cloudflare"
    ? item.localized : undefined
  const machineLang = localized && /^[a-z]{2}$/.test(localized.sourceLanguage) && /^[a-z]{2}$/.test(language)
    ? `${language}-x-mtfrom-${localized.sourceLanguage}` : undefined
  return {
    description: localized?.description?.trim() ? localized.description : item.description,
    category: localized?.category?.trim() ? localized.category : item.category,
    descriptionLang: localized?.description ? machineLang : localized?.sourceLanguage,
    categoryLang: localized?.category ? machineLang : localized?.sourceLanguage,
    translated: Boolean(localized?.description?.trim() || localized?.category?.trim()),
  }
}

export function menuItemMatchesSearch(item: MenuTextItem, query: string, language: string) {
  const displayed = getMenuItemDisplay(item, language)
  const normalized = query.trim().toLocaleLowerCase()
  return !normalized || [item.name, item.description, item.category, displayed.description, displayed.category]
    .some(value => (value || "").toLocaleLowerCase().includes(normalized))
}

export function mergeMenuTranslations<T extends MenuTextItem>(items: T[], translated: MenuTextItem[]): T[] {
  const byId = new Map(translated.map(item => [String(item.id || item._id), item]))
  return items.map(item => {
    const incoming = byId.get(String(item.id || item._id))
    if (!incoming || incoming.businessId !== item.businessId) return item
    // A menu edit may have landed since the original menu read. Rebase source
    // text from canonical API fields, never from localized presentation fields.
    return { ...item, name: incoming.name, description: incoming.description,
      category: incoming.category, localized: incoming.localized }
  })
}

// Both guest add paths project canonical values explicitly. Display metadata is
// never persisted into the basket or copied into an order snapshot.
export function toCanonicalGuestCartItem(item: MenuTextItem & {
  price: number; image?: string; type: "food" | "drinks"
}, quantity = 1): CartItem {
  return {
    id: item.id!, name: item.name, description: item.description || "", category: item.category,
    price: item.price, image: getMenuImageSrc(item.image), quantity, orderCategory: item.type || "food",
  }
}
