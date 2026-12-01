import { StrictMode } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { GuestEventSourceProvider } from "@/components/providers/guest-event-source-provider"
import { ensureSessionId, getTableToken, saveTableToken } from "@/lib/guest-session"
import { useEventSource } from "./use-event-source"

class FakeEventSource {
  static instances: FakeEventSource[] = []
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  listeners = new Map<string, Set<(event: MessageEvent) => void>>()
  constructor(public url: string, public options: EventSourceInit) { FakeEventSource.instances.push(this) }
  addEventListener(event: string, handler: (event: MessageEvent) => void) {
    const listeners = this.listeners.get(event) || new Set()
    listeners.add(handler); this.listeners.set(event, listeners)
  }
  close() { this.closed = true }
  open() { this.onopen?.() }
  error() { this.onerror?.() }
  emit(event: string, data: unknown) {
    // Deliberately allow an already closed fake to emit a queued callback.
    this.listeners.get(event)?.forEach(handler => handler({ data: JSON.stringify(data) } as MessageEvent))
  }
}
const calls = {
  event: vi.fn(), open: vi.fn(), reconnect: vi.fn(), alternate: vi.fn(),
}
function Consumer({ id, extra = false, skipForeground = false, fail = false, overrideUrl }: {
  id: string; extra?: boolean; skipForeground?: boolean; fail?: boolean; overrideUrl?: string
}) {
  const token = getTableToken("sp-a")
  const url = overrideUrl ?? (token ? `/events?role=table&businessId=${sessionStorage.getItem("qs_business_id")}&token=${token}&sessionId=${ensureSessionId()}` : "")
  const { isConnected, close } = useEventSource(url, {
    order_updated: data => { if (fail) throw new Error("fixture callback"); calls.event(id, data) },
    ...(extra ? { waiter_call_updated: (data: unknown) => calls.alternate(id, data) } : {}),
  }, {
    onOpen: () => calls.open(id),
    onReconnect: () => calls.reconnect(id),
    recoverOnVisibility: !skipForeground,
  })
  return <button onClick={close}>{id}:{String(isConnected)}</button>
}
function Tree({ late = false, fail = false, extra = false, skipForeground = false, hideFirst = false }) {
  return <GuestEventSourceProvider servicePointId="sp-a">
    {!hideFirst && <Consumer id="notifications" fail={fail} extra={extra} />}
    <Consumer id="eta" skipForeground={skipForeground} />
    {late && <Consumer id="history" />}
  </GuestEventSourceProvider>
}
const active = () => FakeEventSource.instances.filter(source => !source.closed)
beforeEach(() => {
  vi.useFakeTimers()
  FakeEventSource.instances = []
  Object.values(calls).forEach(mock => mock.mockReset())
  vi.stubGlobal("EventSource", FakeEventSource)
  localStorage.clear(); sessionStorage.clear()
  sessionStorage.setItem("qs_business_id", "business-a")
  ensureSessionId()
  saveTableToken("sp-a", "token-a", new Date(Date.now() + 60000).toISOString())
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

it("shares one persistent source through late mounts, handler changes and unmounts", () => {
  const view = render(<Tree />)
  expect(active()).toHaveLength(1)
  const source = active()[0]
  expect(source.options).toEqual({ withCredentials: true })
  act(() => source.open())
  expect(calls.open.mock.calls.map(([id]) => id)).toEqual(["notifications", "eta"])
  view.rerender(<Tree late extra />)
  expect(calls.open.mock.calls.map(([id]) => id)).toEqual(["notifications", "eta", "history"])
  act(() => source.emit("order_updated", { status: "ready" }))
  expect(calls.event.mock.calls.map(([id]) => id)).toEqual(["notifications", "eta", "history"])
  act(() => source.emit("waiter_call_updated", { call: "fixture" }))
  expect(calls.alternate).toHaveBeenCalledWith("notifications", { call: "fixture" })
  view.rerender(<Tree hideFirst />)
  calls.event.mockClear()
  act(() => source.emit("order_updated", { status: "completed" }))
  expect(calls.event.mock.calls.map(([id]) => id)).toEqual(["eta"])
  expect(FakeEventSource.instances).toHaveLength(1)
  view.unmount()
  expect(active()).toHaveLength(0)
})
it("preserves per-consumer initial, reconnect and foreground recovery", () => {
  const view = render(<Tree skipForeground />)
  const source = active()[0]
  act(() => source.open())
  act(() => source.error())
  expect(screen.getByText("eta:false")).toBeTruthy()
  view.rerender(<Tree late skipForeground />)
  act(() => source.open())
  expect(calls.open.mock.calls.map(([id]) => id)).toEqual(["notifications", "eta", "history"])
  expect(calls.reconnect.mock.calls.map(([id]) => id)).toEqual(["notifications", "eta"])
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" })
  act(() => document.dispatchEvent(new Event("visibilitychange")))
  expect(calls.reconnect.mock.calls.map(([id]) => id)).toEqual(["notifications", "eta", "notifications", "history"])
  expect(active()).toHaveLength(1)
})
it("isolates failed callbacks and keeps event order for unrelated listeners", () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  render(<Tree fail />)
  const source = active()[0]
  act(() => { source.open(); for (const status of ["placed", "preparing", "ready"]) source.emit("order_updated", { status }) })
  expect(calls.event.mock.calls).toEqual([ ["eta", { status: "placed" }], ["eta", { status: "preparing" }], ["eta", { status: "ready" }] ])
})
it("closes an expired visit and ignores queued old-source events", async () => {
  render(<Tree />)
  const old = active()[0]
  act(() => old.open())
  await act(async () => { await vi.advanceTimersByTimeAsync(61000) })
  expect(active()).toHaveLength(0)
  calls.event.mockClear()
  act(() => old.emit("order_updated", { status: "ready" }))
  expect(calls.event).not.toHaveBeenCalled()
})
it("replaces a visit even on the same device, rejecting old token listeners", () => {
  render(<Tree />)
  const old = active()[0]
  act(() => old.open())
  act(() => saveTableToken("sp-a", "token-b", new Date(Date.now() + 60000).toISOString()))
  expect(old.closed).toBe(true)
  expect(active()).toHaveLength(1)
  expect(active()[0].url).toContain("token=token-b")
  calls.event.mockClear()
  act(() => old.emit("order_updated", { status: "ready" }))
  expect(calls.event).not.toHaveBeenCalled()
  act(() => { active()[0].open(); active()[0].emit("order_updated", { status: "placed" }) })
  expect(calls.event).toHaveBeenCalledTimes(2)
})
it("does not merge another business or a different API origin into the visit", () => {
  render(<GuestEventSourceProvider servicePointId="sp-a">
    <Consumer id="wrong" overrideUrl="/events?role=table&businessId=other&token=token-a&sessionId=forged" />
    <Consumer id="external" overrideUrl="https://other.example/events?role=table&businessId=business-a&token=token-a&sessionId=forged" />
  </GuestEventSourceProvider>)
  expect(FakeEventSource.instances).toHaveLength(0)
})
it("keeps Strict Mode at one settled source and caller close only detaches that caller", () => {
  const view = render(<StrictMode><Tree /></StrictMode>)
  expect(active()).toHaveLength(1)
  expect(FakeEventSource.instances.filter(source => source.closed).length).toBeGreaterThanOrEqual(1)
  const source = active()[0]
  act(() => source.open())
  fireEvent.click(screen.getByText("notifications:true"))
  calls.event.mockClear()
  act(() => source.emit("order_updated", { status: "ready" }))
  expect(calls.event.mock.calls.map(([id]) => id)).toEqual(["eta"])
  expect(active()).toHaveLength(1)
  view.unmount()
  expect(active()).toHaveLength(0)
})
it("retains independent sources for non-guest callers outside the shared provider", () => {
  const view = render(<><Consumer id="a" overrideUrl="/events?role=owner&businessId=a" /><Consumer id="b" overrideUrl="/events?role=kitchen&businessId=a" /></>)
  expect(active()).toHaveLength(2)
  view.unmount()
  expect(active()).toHaveLength(0)
})

it("replaces a changed local visit generation even when the token URL is unchanged", () => {
  render(<Tree />)
  const old = active()[0]
  act(() => old.open())
  act(() => saveTableToken("sp-a", "token-a", new Date(Date.now() + 60000).toISOString()))
  expect(old.closed).toBe(true)
  expect(active()).toHaveLength(1)
  expect(active()[0].url).toBe(old.url)
  calls.event.mockClear()
  act(() => old.emit("order_updated", { status: "ready" }))
  expect(calls.event).not.toHaveBeenCalled()
})

it("rapid subscriber navigation does not accumulate handlers or reopen the visit", () => {
  const view = render(<Tree />)
  const source = active()[0]
  act(() => source.open())
  for (let index = 0; index < 20; index++) {
    view.rerender(<Tree late />)
    calls.event.mockClear()
    act(() => source.emit("order_updated", { index }))
    expect(calls.event).toHaveBeenCalledTimes(3)
    view.rerender(<Tree />)
    calls.event.mockClear()
    act(() => source.emit("order_updated", { index }))
    expect(calls.event).toHaveBeenCalledTimes(2)
  }
  expect(FakeEventSource.instances).toHaveLength(1)
})
