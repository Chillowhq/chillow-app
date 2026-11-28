export const SAVED_MENU_ITEMS_STORAGE_KEY = "chillow-saved-menu-items"
export const SAVED_MENU_ITEMS_CHANGE_EVENT = "chillow-saved-menu-items-change"

export type SavedMenuItemRef = {
  businessId: string
  itemId: string
}

function isSavedMenuItemRef(value: unknown): value is SavedMenuItemRef {
  if (!value || typeof value !== "object") return false

  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.businessId === "string" &&
    candidate.businessId.trim().length > 0 &&
    typeof candidate.itemId === "string" &&
    candidate.itemId.trim().length > 0
  )
}

function uniqueSavedMenuItems(items: SavedMenuItemRef[]) {
  const seen = new Set<string>()

  return items.filter((item) => {
    const key = `${item.businessId}:${item.itemId}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function readSavedMenuItems(): SavedMenuItemRef[] {
  if (typeof window === "undefined") return []

  try {
    const raw = window.localStorage.getItem(SAVED_MENU_ITEMS_STORAGE_KEY)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return uniqueSavedMenuItems(parsed.filter(isSavedMenuItemRef))
  } catch {
    // Browser privacy settings, malformed storage, and quota failures must not
    // prevent a guest from using the menu.
    return []
  }
}

function notifySavedMenuItemsChanged() {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(SAVED_MENU_ITEMS_CHANGE_EVENT))
}

export function setSavedMenuItem(
  reference: SavedMenuItemRef,
  shouldSave: boolean,
): SavedMenuItemRef[] {
  const current = readSavedMenuItems()
  const withoutReference = current.filter(
    (item) => item.businessId !== reference.businessId || item.itemId !== reference.itemId,
  )
  const next = shouldSave
    ? uniqueSavedMenuItems([...withoutReference, reference])
    : withoutReference

  if (typeof window === "undefined") return next

  try {
    window.localStorage.setItem(SAVED_MENU_ITEMS_STORAGE_KEY, JSON.stringify(next))
    notifySavedMenuItemsChanged()
    return next
  } catch {
    // Saved meals are an enhancement. Keep the current guest flow usable when
    // localStorage is unavailable, full, or blocked.
    return current
  }
}
