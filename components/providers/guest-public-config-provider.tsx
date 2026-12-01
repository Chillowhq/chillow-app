"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { apiClient } from "@/lib/axios-config"
import { getBusinessId } from "@/lib/business-info"
import { saveBusinessId } from "@/lib/guest-session"

export const GUEST_CONFIG_FRESH_MS = 60000
type ConfigState = { data: any; loading: boolean; error: unknown }
type PublicConfig = ConfigState & {
  businessId: string
  load: (force?: boolean) => Promise<any>
  invalidate: () => void
}
const PublicConfigContext = createContext<PublicConfig | null>(null)

export function usePublicBusinessConfig() {
  const value = useContext(PublicConfigContext)
  if (!value) throw new Error("Public guest configuration requires GuestPublicConfigProvider")
  return value
}

export function GuestPublicConfigProvider({ children, businessId: explicitId }: { children: ReactNode; businessId?: string }) {
  const search = useSearchParams()
  const businessId = explicitId || search.get("businessId") || getBusinessId()
  return <BusinessConfig key={businessId} businessId={businessId}>{children}</BusinessConfig>
}

function BusinessConfig({ children, businessId }: { children: ReactNode; businessId: string }) {
  const pathname = usePathname()
  const [state, setState] = useState<ConfigState>({ data: null, loading: true, error: null })
  const current = useRef({ data: null as any, updated: 0, request: null as Promise<any> | null, generation: 0 })
  const mounted = useRef(false)
  const load = useCallback((force = false): Promise<any> => {
    const cache = current.current
    if (cache.request) return cache.request
    if (!force && cache.data && Date.now() - cache.updated < GUEST_CONFIG_FRESH_MS) return Promise.resolve(cache.data)
    if (!businessId) return Promise.reject(new Error("Guest business is unavailable"))
    const generation = cache.generation
    if (mounted.current) setState(previous => ({ ...previous, loading: !previous.data, error: null }))
    const request = apiClient.get(`/public/business-config?businessId=${encodeURIComponent(businessId)}`)
      .then(response => {
        if (!mounted.current) throw new Error("Public configuration context ended")
        if (response.data?.businessId !== businessId) throw new Error("Public configuration business mismatch")
        if (generation !== cache.generation) throw new Error("Public configuration was invalidated")
        cache.data = response.data
        cache.updated = Date.now()
        if (mounted.current) setState({ data: response.data, loading: false, error: null })
        return response.data
      }).catch(error => {
        if (mounted.current && generation === cache.generation) setState(previous => ({ ...previous, loading: false, error }))
        throw error
      }).finally(() => { if (cache.request === request) cache.request = null })
    cache.request = request
    return request
  }, [businessId])
  const invalidate = useCallback(() => {
    const cache = current.current
    cache.generation++
    cache.updated = 0
    cache.request = null
  }, [])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    if (businessId) saveBusinessId(businessId)
    void load().catch(() => {})
  }, [businessId, load, pathname])
  useEffect(() => {
    const revalidate = () => { if (current.current.data && document.visibilityState === "visible") void load().catch(() => {}) }
    const timer = window.setInterval(revalidate, GUEST_CONFIG_FRESH_MS)
    window.addEventListener("online", revalidate)
    document.addEventListener("visibilitychange", revalidate)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("online", revalidate)
      document.removeEventListener("visibilitychange", revalidate)
    }
  }, [load])
  const value = useMemo(() => ({ ...state, businessId, load, invalidate }), [state, businessId, load, invalidate])
  return <PublicConfigContext.Provider value={value}>{children}</PublicConfigContext.Provider>
}
