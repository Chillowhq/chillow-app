"use client"

import { useCallback, useEffect, useState } from "react"
import {
  readSavedMenuItems,
  SAVED_MENU_ITEMS_CHANGE_EVENT,
  SAVED_MENU_ITEMS_STORAGE_KEY,
  setSavedMenuItem,
} from "@/lib/saved-menu-items"

export function useSavedMenuItems(businessId: string) {
  const [savedItemIds, setSavedItemIds] = useState<string[]>([])

  const refreshSavedItems = useCallback(() => {
    const ids = readSavedMenuItems()
      .filter((item) => item.businessId === businessId)
      .map((item) => item.itemId)
    setSavedItemIds(ids)
  }, [businessId])

  useEffect(() => {
    refreshSavedItems()

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === SAVED_MENU_ITEMS_STORAGE_KEY || event.key === null) {
        refreshSavedItems()
      }
    }

    window.addEventListener(SAVED_MENU_ITEMS_CHANGE_EVENT, refreshSavedItems)
    window.addEventListener("storage", handleStorageChange)

    return () => {
      window.removeEventListener(SAVED_MENU_ITEMS_CHANGE_EVENT, refreshSavedItems)
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [refreshSavedItems])

  const isSavedMenuItem = useCallback(
    (itemId?: string) => Boolean(itemId && savedItemIds.includes(itemId)),
    [savedItemIds],
  )

  const toggleSavedMenuItem = useCallback(
    (itemId?: string) => {
      if (!itemId) return
      const next = setSavedMenuItem(
        { businessId, itemId },
        !savedItemIds.includes(itemId),
      )
      setSavedItemIds(
        next.filter((item) => item.businessId === businessId).map((item) => item.itemId),
      )
    },
    [businessId, savedItemIds],
  )

  return { savedItemIds, isSavedMenuItem, toggleSavedMenuItem }
}
