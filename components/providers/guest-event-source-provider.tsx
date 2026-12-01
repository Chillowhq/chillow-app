"use client"

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { getBusinessId } from "@/lib/business-info"
import { ensureSessionId, getSessionInstanceId, getTableToken } from "@/lib/guest-session"
import { createGuestEventSource, resolveEventSourceUrl } from "@/lib/guest-event-source"

const GuestEventSourceContext = createContext<ReturnType<typeof createGuestEventSource> | null>(null)
export function useOptionalGuestEventSource() { return useContext(GuestEventSourceContext) }

function readScope(servicePointId: string) {
  const token = getTableToken(servicePointId)
  const businessId = getBusinessId()
  if (!servicePointId || !token || !businessId) return null
  // Legacy token entries retain server validation. A persistent device ID
  // alone can never open a protected connection.
  return JSON.stringify([businessId, servicePointId, getSessionInstanceId(servicePointId), ensureSessionId(), token])
}

export function GuestEventSourceProvider({ children, servicePointId }: { children: ReactNode; servicePointId: string }) {
  const [scope, setScope] = useState(() => readScope(servicePointId))
  const transport = useMemo(() => createGuestEventSource({
    isCurrent: () => scope !== null && readScope(servicePointId) === scope,
    accepts(url) {
      if (!scope || readScope(servicePointId) !== scope) return false
      const [businessId, , , sessionId, token] = JSON.parse(scope) as string[]
      try {
        const parsed = new URL(resolveEventSourceUrl(url))
        const endpoint = new URL(resolveEventSourceUrl("/events"))
        return parsed.origin === endpoint.origin && parsed.pathname === endpoint.pathname
          && ["table", "anon", "customer"].includes(parsed.searchParams.get("role") || "anon")
          && parsed.searchParams.get("businessId") === businessId
          && parsed.searchParams.get("sessionId") === sessionId
          && parsed.searchParams.get("token") === token
      } catch { return false }
    },
  }), [scope, servicePointId])
  useEffect(() => {
    const sync = () => {
      const nextScope = readScope(servicePointId)
      if (nextScope !== scope) { transport.deactivate(); setScope(nextScope) }
    }
    transport.activate()
    sync()
    const timer = window.setInterval(sync, 1000)
    window.addEventListener("qs:guest-visit-changed", sync)
    window.addEventListener("storage", sync)
    document.addEventListener("visibilitychange", sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("qs:guest-visit-changed", sync)
      window.removeEventListener("storage", sync)
      document.removeEventListener("visibilitychange", sync)
      transport.deactivate()
    }
  }, [scope, servicePointId, transport])
  return <GuestEventSourceContext.Provider value={transport}>{children}</GuestEventSourceContext.Provider>
}
