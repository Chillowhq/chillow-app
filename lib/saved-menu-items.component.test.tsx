import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  readSavedMenuItems,
  SAVED_MENU_ITEMS_CHANGE_EVENT,
  SAVED_MENU_ITEMS_STORAGE_KEY,
  setSavedMenuItem,
} from "./saved-menu-items"

describe("saved menu item storage", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("persists only a unique business and menu-item identifier pair", () => {
    setSavedMenuItem({ businessId: "business-a", itemId: "item-1" }, true)
    setSavedMenuItem({ businessId: "business-a", itemId: "item-1" }, true)
    setSavedMenuItem({ businessId: "business-b", itemId: "item-1" }, true)

    expect(readSavedMenuItems()).toEqual([
      { businessId: "business-a", itemId: "item-1" },
      { businessId: "business-b", itemId: "item-1" },
    ])
    expect(JSON.parse(localStorage.getItem(SAVED_MENU_ITEMS_STORAGE_KEY) || "[]")).toEqual([
      { businessId: "business-a", itemId: "item-1" },
      { businessId: "business-b", itemId: "item-1" },
    ])
  })

  it("removes only the requested business-scoped item and notifies current-tab consumers", () => {
    const listener = vi.fn()
    window.addEventListener(SAVED_MENU_ITEMS_CHANGE_EVENT, listener)

    setSavedMenuItem({ businessId: "business-a", itemId: "item-1" }, true)
    setSavedMenuItem({ businessId: "business-b", itemId: "item-1" }, true)
    setSavedMenuItem({ businessId: "business-a", itemId: "item-1" }, false)

    expect(readSavedMenuItems()).toEqual([{ businessId: "business-b", itemId: "item-1" }])
    expect(listener).toHaveBeenCalledTimes(3)
    window.removeEventListener(SAVED_MENU_ITEMS_CHANGE_EVENT, listener)
  })

  it("treats malformed or blocked browser storage as an empty saved list", () => {
    localStorage.setItem(SAVED_MENU_ITEMS_STORAGE_KEY, "not-json")
    expect(readSavedMenuItems()).toEqual([])

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked")
    })
    expect(readSavedMenuItems()).toEqual([])
  })
})
