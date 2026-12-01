"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import type { MenuItem } from "@/app/owner/menu/page"
import { apiClient } from "@/lib/axios-config"
import { usePublicBusinessConfig } from "./guest-public-config-provider"
import { useGuestTranslation } from "./guest-language-provider"

export const GUEST_MENU_FRESH_MS = 30000
const POPULAR_FRESH_MS = 60000
type RankedMenuItem = MenuItem & { orderCount?: number }
type MenuResource = {
  items: MenuItem[]
  popular: MenuItem[]
  loading: boolean
  error: unknown
  load: (force?: boolean) => Promise<MenuItem[]>
  loadPopular: (force?: boolean) => Promise<MenuItem[]>
  invalidate: () => void
}
const MenuContext = createContext<MenuResource | null>(null)
export function useOptionalGuestMenu() { return useContext(MenuContext) }
export function useGuestMenu() {
  const value = useOptionalGuestMenu()
  if (!value) throw new Error("Guest menu requires GuestMenuProvider")
  return value
}
function normalize(item: MenuItem) {
  return { ...item, id: item.id || item._id, image: item.image || item.imageUrl, orderCategory: item.orderCategory || item.type }
}

export function GuestMenuProvider({ children, audience = "guest" }: { children: ReactNode; audience?: "guest" | "staff" }) {
  const { businessId } = usePublicBusinessConfig()
  return <BusinessMenu key={`${businessId}:${audience}`} audience={audience} businessId={businessId}>{children}</BusinessMenu>
}

function BusinessMenu({ children, audience, businessId }: { children: ReactNode; audience: "guest" | "staff"; businessId: string }) {
  const { data: config } = usePublicBusinessConfig()
  const { language } = useGuestTranslation()
  const [items, setItems] = useState<MenuItem[]>([])
  const [popular, setPopular] = useState<RankedMenuItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [overlays, setOverlays] = useState<Record<string, MenuItem[]>>({})
  const [revision, setRevision] = useState(0)
  const [overlayRefresh, setOverlayRefresh] = useState(0)
  const menuCache = useRef({ data: null as MenuItem[] | null, updated: 0, request: null as Promise<MenuItem[]> | null })
  const popularCache = useRef({ data: null as RankedMenuItem[] | null, updated: 0, request: null as Promise<RankedMenuItem[]> | null })
  const mounted = useRef(false)
  const version = useRef(0)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const audienceQuery = audience === "guest" ? "&audience=guest" : ""
  const load = useCallback((force = false) => {
    const cache = menuCache.current
    if (cache.request) return cache.request
    if (!force && cache.data && Date.now() - cache.updated < GUEST_MENU_FRESH_MS) return Promise.resolve(cache.data)
    const generation = version.current
    setLoading(true)
    setError(null)
    const request = apiClient.get(`/menu-items?businessId=${encodeURIComponent(businessId)}${audienceQuery}`).then(response => {
      if (!mounted.current) throw new Error("Menu context ended")
      if (!Array.isArray(response.data) || response.data.some(item => item.businessId !== businessId)) throw new Error("Invalid guest menu scope")
      if (generation !== version.current) throw new Error("Menu was invalidated")
      cache.data = response.data.map(normalize)
      cache.updated = Date.now()
      if (mounted.current) setItems(cache.data!)
      return cache.data!
    }).catch(error => {
      if (mounted.current && generation === version.current) setError(error)
      throw error
    }).finally(() => {
      if (cache.request === request) { cache.request = null; if (mounted.current) setLoading(false) }
    })
    cache.request = request
    return request
  }, [audienceQuery, businessId])
  const loadPopular = useCallback((force = false) => {
    const cache = popularCache.current
    if (cache.request) return cache.request
    if (!force && cache.data && Date.now() - cache.updated < POPULAR_FRESH_MS) return Promise.resolve(cache.data)
    const generation = version.current
    const request = apiClient.get(`/menu-items/popular?businessId=${encodeURIComponent(businessId)}${audienceQuery}`).then(response => {
      if (!mounted.current) throw new Error("Menu context ended")
      if (!Array.isArray(response.data) || response.data.some(item => item.businessId !== businessId)) throw new Error("Invalid popular menu scope")
      if (generation !== version.current) throw new Error("Menu was invalidated")
      cache.data = response.data.map(normalize)
      cache.updated = Date.now()
      if (mounted.current) setPopular(cache.data!)
      return cache.data!
    }).finally(() => { if (cache.request === request) cache.request = null })
    cache.request = request
    return request
  }, [audienceQuery, businessId])
  const invalidate = useCallback(() => {
    version.current++
    menuCache.current.updated = 0
    menuCache.current.request = null
    popularCache.current.updated = 0
    popularCache.current.request = null
    setOverlays({})
    setRevision(value => value + 1)
  }, [])
  useEffect(() => {
    const revalidate = () => {
      if (document.visibilityState === "visible" && menuCache.current.data && config?.orderingPreferences?.qrOrderingEnabled !== false) void load().catch(() => {})
    }
    const timer = window.setInterval(revalidate, GUEST_MENU_FRESH_MS)
    document.addEventListener("visibilitychange", revalidate)
    window.addEventListener("online", revalidate)
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", revalidate); window.removeEventListener("online", revalidate) }
  }, [load, config?.orderingPreferences?.qrOrderingEnabled])

  const signature = JSON.stringify(items.map(({ id, name, description, category }) => [id, name, description, category]))
  const sourceLanguage = config?.menuSourceLanguage
  const overlayKey = JSON.stringify([businessId, sourceLanguage, language, signature, revision])
  const localizedCache = useRef(new Map<string, { data: MenuItem[]; updated: number }>())
  const previousItems = useRef(items)
  useEffect(() => {
    const changed = previousItems.current !== items
    previousItems.current = items
    if (!changed) return
    const cached = localizedCache.current.get(overlayKey)
    if (cached && Date.now() - cached.updated >= GUEST_MENU_FRESH_MS && cached.data.some(item => item.localized?.status === "ready")) {
      setOverlayRefresh(value => value + 1)
    }
  }, [items, overlayKey])
  useEffect(() => {
    if (audience !== "guest" || !config || config.orderingPreferences?.qrOrderingEnabled === false || !items.length || sourceLanguage === null || sourceLanguage === language) return
    const cached = localizedCache.current.get(overlayKey)
    if (cached && Date.now() - cached.updated < GUEST_MENU_FRESH_MS && !cached.data.some(item => item.localized?.status === "pending")) {
      setOverlays(previous => ({ ...previous, [overlayKey]: cached.data }))
      return
    }
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    const delays = [2000, 5000, 10000, 15000, 20000]
    const fetchOverlay = async () => {
      try {
        const response = await apiClient.get(`/menu-items?businessId=${encodeURIComponent(businessId)}&lang=${language}&audience=guest`, { signal: controller.signal, timeout: 10000 })
        if (controller.signal.aborted || !Array.isArray(response.data)) return
        const data: MenuItem[] = response.data.filter(item => item.businessId === businessId)
        localizedCache.current.set(overlayKey, { data, updated: Date.now() })
        if (localizedCache.current.size > 20) localizedCache.current.delete(localizedCache.current.keys().next().value!)
        if (mounted.current) setOverlays(Object.fromEntries([...localizedCache.current.entries()].map(([key, entry]) => [key, entry.data])))
        if (data.some(item => item.localized?.status === "pending") && attempt < delays.length) timer = setTimeout(() => void fetchOverlay(), delays[attempt++])
      } catch { /* Canonical menu remains usable when translation is unavailable. */ }
    }
    void fetchOverlay()
    return () => { controller.abort(); if (timer) clearTimeout(timer) }
  // Signature represents canonical source text. Price/stock updates retain overlays.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience, businessId, language, overlayKey, overlayRefresh, sourceLanguage, Boolean(config), config?.orderingPreferences?.qrOrderingEnabled])

  const displayItems = useMemo(() => {
    const translated = new Map((overlays[overlayKey] || []).map(item => [item.id || item._id, item]))
    return items.map(item => {
      const incoming = translated.get(item.id || item._id)
      if (!incoming || incoming.name !== item.name || incoming.description !== item.description || incoming.category !== item.category) return item
      return { ...item, localized: incoming.localized }
    })
  }, [items, overlays, overlayKey])
  const displayPopular = useMemo(() => {
    const current = new Map(displayItems.map(item => [item.id, item]))
    return popular.flatMap(item => {
      const canonical = current.get(item.id)
      return canonical ? [{ ...canonical, orderCount: item.orderCount }] : []
    })
  }, [displayItems, popular])
  const value = useMemo(() => ({ items: displayItems, popular: displayPopular, loading, error, load, loadPopular, invalidate }), [displayItems, displayPopular, loading, error, load, loadPopular, invalidate])
  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>
}
