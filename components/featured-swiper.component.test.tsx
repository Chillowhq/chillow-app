import { describe, expect, it } from "vitest"
import type { MenuItem } from "@/app/owner/menu/page"
import { selectFeaturedItems } from "./featured-swiper"

function menuItem(id: string, category: string, image = `https://images.example/${id}.webp`): MenuItem {
  return {
    id,
    businessId: "business-a",
    name: id,
    description: "Description",
    price: 10,
    prepTimeMinutes: 10,
    imageUrl: image,
    image,
    category,
    type: "food",
    isAvailable: true,
  }
}

function categories(items: MenuItem[]) {
  return items.map((item) => item.category)
}

describe("selectFeaturedItems", () => {
  it("selects one image-bearing item from each of the first five categories", () => {
    const items: MenuItem[] = [
      menuItem("appetizer-1", "Appetizers"),
      menuItem("appetizer-2", "Appetizers"),
      menuItem("main-1", "Mains"),
      menuItem("dessert-1", "Desserts"),
      menuItem("drink-1", "Drinks"),
      menuItem("breakfast-1", "Breakfast"),
    ]

    expect(categories(selectFeaturedItems(items))).toEqual([
      "Appetizers",
      "Mains",
      "Desserts",
      "Drinks",
      "Breakfast",
    ])
  })

  it("fairly rotates through three represented categories after the first pass", () => {
    const items = [
      menuItem("appetizer-1", "Appetizers"),
      menuItem("appetizer-2", "Appetizers"),
      menuItem("main-1", "Mains"),
      menuItem("main-2", "Mains"),
      menuItem("dessert-1", "Desserts"),
      menuItem("dessert-2", "Desserts"),
    ]

    expect(categories(selectFeaturedItems(items))).toEqual([
      "Appetizers",
      "Mains",
      "Desserts",
      "Appetizers",
      "Mains",
    ])
  })

  it("fairly rotates between two categories without duplicating an item", () => {
    const items = [
      menuItem("appetizer-1", "Appetizers"),
      menuItem("appetizer-2", "Appetizers"),
      menuItem("appetizer-3", "Appetizers"),
      menuItem("main-1", "Mains"),
      menuItem("main-2", "Mains"),
      menuItem("main-3", "Mains"),
    ]
    const selected = selectFeaturedItems(items)

    expect(categories(selected)).toEqual(["Appetizers", "Mains", "Appetizers", "Mains", "Appetizers"])
    expect(new Set(selected.map((item) => item.id)).size).toBe(selected.length)
  })

  it("keeps the existing item order when only one category has eligible images", () => {
    const items = [
      menuItem("appetizer-1", "Appetizers"),
      menuItem("appetizer-2", "Appetizers"),
      menuItem("appetizer-3", "Appetizers"),
      menuItem("appetizer-4", "Appetizers"),
      menuItem("appetizer-5", "Appetizers"),
      menuItem("appetizer-6", "Appetizers"),
    ]

    expect(selectFeaturedItems(items).map((item) => item.id)).toEqual([
      "appetizer-1",
      "appetizer-2",
      "appetizer-3",
      "appetizer-4",
      "appetizer-5",
    ])
  })

  it("skips missing images, keeps uncategorized items independent, and uses canonical categories", () => {
    const items: MenuItem[] = [
      menuItem("missing-image", "Appetizers", " "),
      { ...menuItem("uncategorized-1", ""), localized: { language: "it", sourceLanguage: "en", provider: "cloudflare", status: "ready", category: "Antipasti" } },
      menuItem("uncategorized-2", ""),
      { ...menuItem("main-1", "Mains"), localized: { language: "it", sourceLanguage: "en", provider: "cloudflare", status: "ready", category: "Secondi" } },
    ]

    expect(selectFeaturedItems(items).map((item) => item.id)).toEqual([
      "uncategorized-1",
      "uncategorized-2",
      "main-1",
    ])
  })

  it("returns only the available eligible items when there are fewer than five", () => {
    expect(selectFeaturedItems([
      menuItem("appetizer-1", "Appetizers"),
      menuItem("main-1", "Mains"),
      menuItem("missing-image", "Desserts", ""),
    ]).map((item) => item.id)).toEqual(["appetizer-1", "main-1"])
    expect(selectFeaturedItems([menuItem("missing-image", "Desserts", "")])).toEqual([])
  })
})
