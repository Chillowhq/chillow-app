"use client"

import { useEffect, useRef, useState } from "react"
import { useOptionalGuestEventSource } from "@/components/providers/guest-event-source-provider"
import { isGuestEventUrl, resolveEventSourceUrl } from "@/lib/guest-event-source"

export type EventSourceConnectionState =
    | "disconnected"
    | "connecting"
    | "connected"
    | "reconnecting"

/**
 * useEventSource hook
 * Connects to a server-sent events (SSE) stream and handles reconnections.
 */
export function useEventSource(
    url: string,
    handlers: Record<string, (data: any) => void>,
    options?: {
        onReconnect?: () => void
        onOpen?: () => void
        recoverOnVisibility?: boolean
    }
) {
    const sharedTransport = useOptionalGuestEventSource()
    const subscriptionRef = useRef<{ unsubscribe: () => void; update: () => void } | null>(null)
    const eventSourceRef = useRef<EventSource | null>(null)
    const handlersRef = useRef(handlers)
    const optionsRef = useRef(options)
    const hasConnectedOnce = useRef(false)
    const [isConnected, setIsConnected] = useState(false)
    const [connectionState, setConnectionState] = useState<EventSourceConnectionState>("disconnected")

    // Keep handlers up to date without triggering reconnection
    useEffect(() => {
        handlersRef.current = handlers
        subscriptionRef.current?.update()
    }, [handlers])

    useEffect(() => {
        optionsRef.current = options
    }, [options])

    useEffect(() => {
        if (!url) {
            setIsConnected(false)
            setConnectionState("disconnected")
            return
        }

        setConnectionState("connecting")

        if (sharedTransport && isGuestEventUrl(url)) {
            const absoluteUrl = resolveEventSourceUrl(url)
            const subscription = sharedTransport.subscribe(absoluteUrl, {
                handlers: () => handlersRef.current,
                options: () => optionsRef.current,
                connected: (connected) => {
                    setIsConnected(connected)
                    setConnectionState(connected ? "connected" : "reconnecting")
                },
            })
            subscriptionRef.current = subscription
            return () => {
                subscription.unsubscribe()
                if (subscriptionRef.current === subscription) subscriptionRef.current = null
                setIsConnected(false)
                setConnectionState("disconnected")
            }
        }

        const connect = () => {
            // Close existing if any
            if (eventSourceRef.current) {
                eventSourceRef.current.close()
            }

            const absoluteUrl = url.startsWith("http")
                ? url
                : `${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000"}${url}`

            const es = new EventSource(absoluteUrl, { withCredentials: true })
            eventSourceRef.current = es

            es.onopen = () => {
                setIsConnected(true)
                setConnectionState("connected")

                // First connection
                if (!hasConnectedOnce.current) {
                    hasConnectedOnce.current = true
                    optionsRef.current?.onOpen?.()
                    return
                }

                // Reconnection after sleep/network loss
                optionsRef.current?.onReconnect?.()
            }

            es.onerror = () => {
                // Transport interruptions recover through native EventSource.
                // Do not turn a recoverable disconnect into a Next dev error
                // overlay or log the guest token embedded in the stream URL.
                console.warn("[SSE] Connection interrupted; reconnecting.")
                setIsConnected(false)
                setConnectionState("reconnecting")
                // Native EventSource will automatically try to reconnect.
            }

            // Attach dynamic handlers
            Object.keys(handlersRef.current).forEach((eventName) => {
                es.addEventListener(eventName, (event: MessageEvent) => {
                    try {
                        const data = JSON.parse(event.data)
                        handlersRef.current[eventName](data)
                    } catch (err) {
                        console.error(`[SSE] Failed to parse event: ${eventName}`, err)
                    }
                })
            })

        }

        connect()

        const handleVisibilityChange = () => {
            if (
                document.visibilityState === "visible" &&
                optionsRef.current?.recoverOnVisibility !== false
            ) {
                optionsRef.current?.onReconnect?.()
            }
        }

        document.addEventListener("visibilitychange", handleVisibilityChange)

        return () => {
            document.removeEventListener("visibilitychange", handleVisibilityChange)

            if (eventSourceRef.current) {
                eventSourceRef.current.close()
                eventSourceRef.current = null
            }

            setIsConnected(false)
            setConnectionState("disconnected")
            hasConnectedOnce.current = false
        }
    }, [url, sharedTransport])

    return {
        isConnected,
        connectionState,
        close: () => {
            if (subscriptionRef.current) {
                subscriptionRef.current.unsubscribe()
            } else {
                eventSourceRef.current?.close()
            }
            setIsConnected(false)
            setConnectionState("disconnected")
        },
    }
}
