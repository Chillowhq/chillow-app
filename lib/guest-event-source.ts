export type GuestEventHandlers = Record<string, (data: any) => void>
export type GuestEventOptions = {
  onOpen?: () => void
  onReconnect?: () => void
  recoverOnVisibility?: boolean
}
export function resolveEventSourceUrl(url: string) {
  return url.startsWith("http") ? url : `${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000"}${url}`
}
type Subscriber = {
  handlers: () => GuestEventHandlers
  options: () => GuestEventOptions | undefined
  connected: (value: boolean) => void
}

export function isGuestEventUrl(url: string) {
  try {
    const parsed = new URL(resolveEventSourceUrl(url))
    const endpoint = new URL(resolveEventSourceUrl("/events"))
    return parsed.pathname === endpoint.pathname && ["table", "anon", "customer"].includes(parsed.searchParams.get("role") || "anon")
  } catch { return false }
}

// Owned by one mounted QR guest provider. There is no module-global registry.
export function createGuestEventSource({ accepts, isCurrent,
  createSource = (url: string) => new EventSource(url, { withCredentials: true }),
}: {
  accepts: (url: string) => boolean
  isCurrent: () => boolean
  createSource?: (url: string) => EventSource
}) {
  const subscribers = new Map<Subscriber, { opened: boolean }>()
  const attachedEvents = new Set<string>()
  let source: EventSource | null = null
  let target = ""
  let active = false
  let connected = false

  function invoke(callback: (() => unknown) | undefined, event: string) {
    try {
      const result = callback?.()
      // Reconciliation callbacks may be async. One rejected consumer must not
      // interrupt delivery to its siblings or become an unhandled rejection.
      if (result && typeof (result as PromiseLike<unknown>).then === "function") {
        void Promise.resolve(result).catch(() => console.error("[SSE] Consumer callback failed", { event }))
      }
    } catch { console.error("[SSE] Consumer callback failed", { event }) }
  }

  function notifyConnection(value: boolean) {
    connected = value
    for (const subscriber of subscribers.keys()) invoke(() => subscriber.connected(value), "connection")
  }
  function closeSource() {
    source?.close()
    source = null
    attachedEvents.clear()
    notifyConnection(false)
  }
  function usable() {
    if (!active) return false
    if (isCurrent()) return true
    closeSource()
    return false
  }
  function opened(subscriber: Subscriber) {
    const state = subscribers.get(subscriber)
    if (!state) return
    const callback = state.opened ? subscriber.options()?.onReconnect : subscriber.options()?.onOpen
    state.opened = true
    invoke(callback, "open")
  }
  function attachEvents() {
    const currentSource = source
    if (!currentSource) return
    for (const subscriber of subscribers.keys()) {
      for (const event of Object.keys(subscriber.handlers())) {
        if (attachedEvents.has(event)) continue
        attachedEvents.add(event)
        currentSource.addEventListener(event, (message: MessageEvent) => {
          if (source !== currentSource || !usable()) return
          let data: unknown
          try { data = JSON.parse(message.data) }
          catch { console.error("[SSE] Invalid event payload", { event }); return }
          for (const listener of [...subscribers.keys()]) {
            if (!subscribers.has(listener) || !usable()) continue
            const handler = listener.handlers()[event]
            if (handler) invoke(() => handler(data), event)
          }
        })
      }
    }
  }
  function connect() {
    if (source || !target || !subscribers.size || !usable()) return
    const currentSource = createSource(target)
    source = currentSource
    currentSource.onopen = () => {
      if (source !== currentSource || !usable()) return
      notifyConnection(true)
      for (const subscriber of [...subscribers.keys()]) if (subscribers.has(subscriber)) opened(subscriber)
    }
    currentSource.onerror = () => {
      if (source !== currentSource || !usable()) return
      console.warn("[SSE] Connection interrupted; reconnecting.")
      notifyConnection(false)
      // The physical EventSource retains its native reconnection behavior.
    }
    attachEvents()
  }
  function foreground() {
    if (document.visibilityState !== "visible" || !usable()) return
    for (const subscriber of [...subscribers.keys()]) {
      if (subscribers.has(subscriber) && subscriber.options()?.recoverOnVisibility !== false) {
        invoke(subscriber.options()?.onReconnect, "visibility")
      }
    }
  }
  return {
    activate() {
      if (active) return
      active = true
      document.addEventListener("visibilitychange", foreground)
      connect()
    },
    deactivate() {
      active = false
      document.removeEventListener("visibilitychange", foreground)
      closeSource()
      // A Strict Mode reactivation is a fresh physical connection for every
      // remaining subscriber, just like the original effect setup/cleanup.
      for (const state of subscribers.values()) state.opened = false
    },
    subscribe(url: string, subscriber: Subscriber) {
      if (!accepts(url)) {
        subscriber.connected(false)
        return { unsubscribe() {}, update() {} }
      }
      target = url
      subscribers.set(subscriber, { opened: false })
      connect()
      attachEvents()
      subscriber.connected(connected)
      if (connected) opened(subscriber)
      return {
        unsubscribe() {
          subscribers.delete(subscriber)
          subscriber.connected(false)
          // Keep the visit transport through route transitions. The owner
          // closes it when the visit changes, expires or leaves the guest app.
        },
        update() { if (subscribers.has(subscriber)) attachEvents() },
      }
    },
  }
}
