"use client"

import { useEffect, useState, useCallback, useRef, useMemo } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  ShoppingBag,
  DollarSign,
  Users,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  ArrowRight,
  RefreshCw,
  Star,
  MessageSquare,
  UtensilsCrossed,
  CreditCard,
  Zap,
  ChevronRight,
  Package,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts"
import { apiClient } from "@/lib/axios-config"
import { useAuthGuard } from "@/hooks/use-auth-guard"
import { hasManagementArea, hasManagementPermission, MANAGEMENT_ACCESS_AREAS, MANAGER_PERMISSIONS } from "@/lib/manager-permissions"
import { formatPrice } from "@/lib/localization"
import { useBusinessSettings } from "@/contexts/BusinessContext"
import GuidedSetupChecklist, { type SetupProgress } from "@/components/owner/GuidedSetupChecklist"
import { PageHeader } from "@/components/shared/PageHeader"
import { useSetupProgress } from "@/contexts/SetupProgressContext"
import { useEventSource } from "@/hooks/use-event-source"
import { HotelDashboard } from "@/components/owner/dashboard/HotelDashboard"
import {
  DashboardActivityTimeline,
  DashboardConnectionStatus,
  DashboardMetricCard,
  DashboardSectionHeading,
  type DashboardActivityEvent,
} from "@/components/owner/dashboard/DashboardPrimitives"
import type { HotelDashboardPayload } from "@/types/owner-dashboard"

// ─── Types ────────────────────────────────────────────────────────────────────
interface Snapshot {
  todayOrders: number
  todayRevenue: number
  tablesServed: number
  totalMenuItems: number
  activeOrders: number
}

interface BusinessHealth {
  onlinePayments: "active" | "not_configured"
  billing: "active" | "past_due" | "incomplete"
  staffOnline: number
}

interface ActionItem {
  type: string
  severity: "error" | "warning" | "info"
  message: string
  href: string
}

interface ActivityEvent {
  type: string
  icon: string
  message: string
  sub: string
  time: string
}

interface FeedbackPreview {
  id: string
  rating: number
  comment: string
  sentiment: string
  createdAt: string
}

interface HourlyPoint {
  hour: string
  revenue: number
}

interface SessionOverview {
  activeSessionsNow: number
  activeTablesNow: number
  tables: { servicePointLabel: string; label?: string; activeDevices: number }[]
}

interface DashboardPayload {
  dashboardType?: "foodService" | "hotel"
  snapshot: Snapshot
  businessHealth: BusinessHealth
  actionItems: ActionItem[]
  activityFeed: ActivityEvent[]
  feedbackPreview: FeedbackPreview[]
  hourlyRevenue: HourlyPoint[]
  reconciliationCount?: number
  sessionOverview?: SessionOverview
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function businessDateFormatter(
  timezone: string | undefined,
  options: Intl.DateTimeFormatOptions,
) {
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: timezone })
  } catch {
    return new Intl.DateTimeFormat("en-US", options)
  }
}

function greeting(timezone?: string) {
  const hour = businessDateFormatter(timezone, { hour: "numeric", hourCycle: "h23" })
    .formatToParts(new Date())
    .find((part) => part.type === "hour")?.value
  const h = Number(hour ?? new Date().getHours())
  if (h < 12) return "Good Morning"
  if (h < 17) return "Good Afternoon"
  return "Good Evening"
}

function relativeTime(iso: string) {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (diff < 60) return "just now"
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return new Date(iso).toLocaleDateString()
}

function todayLabel(timezone?: string) {
  return businessDateFormatter(timezone, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date())
}

function businessDayKey(value: string | Date, timezone?: string) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = businessDateFormatter(timezone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const part = (type: "year" | "month" | "day") => parts.find((item) => item.type === type)?.value
  const year = part("year")
  const month = part("month")
  const day = part("day")
  return year && month && day ? `${year}-${month}-${day}` : null
}

function millisecondsUntilNextBusinessDay(timezone?: string) {
  const now = new Date()
  const currentDay = businessDayKey(now, timezone)
  if (!currentDay) return 60 * 60 * 1000

  let lower = now.getTime()
  let upper = lower + (36 * 60 * 60 * 1000)
  while (businessDayKey(new Date(upper), timezone) === currentDay) {
    upper += 6 * 60 * 60 * 1000
  }

  while (upper - lower > 1000) {
    const midpoint = Math.floor((lower + upper) / 2)
    if (businessDayKey(new Date(midpoint), timezone) === currentDay) lower = midpoint
    else upper = midpoint
  }

  return Math.max(1000, upper - now.getTime() + 1000)
}

const SEVERITY_CONFIG = {
  error: { icon: XCircle, bg: "bg-red-50 dark:bg-red-950/30", border: "border-red-200 dark:border-red-800/50", text: "text-red-700 dark:text-red-400", iconColor: "text-red-500" },
  warning: { icon: AlertTriangle, bg: "bg-amber-50 dark:bg-amber-950/30", border: "border-amber-200 dark:border-amber-800/50", text: "text-amber-700 dark:text-amber-400", iconColor: "text-amber-500" },
  info: { icon: Info, bg: "bg-blue-50 dark:bg-blue-950/30", border: "border-blue-200 dark:border-blue-800/50", text: "text-blue-700 dark:text-blue-400", iconColor: "text-blue-500" },
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function RevenueSparkline({ points }: { points: HourlyPoint[] }) {
  return (
    <div className="h-9 w-full" role="img" aria-label="Revenue distribution across the business day">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <Line
            type="monotone"
            dataKey="revenue"
            stroke="var(--primary)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function HealthBadge({ status, label }: { status: "green" | "yellow" | "red" | "gray"; label: string }) {
  const cfg = {
    green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
    yellow: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    red: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    gray: "bg-secondary text-muted-foreground",
  }
  const dot = { green: "bg-emerald-500", yellow: "bg-amber-500", red: "bg-red-500", gray: "bg-gray-400" }
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${cfg[status]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot[status]}`} />
      {label}
    </span>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function OwnerCommandCenter() {
  const { user } = useAuthGuard()
  const { currency, capabilities, term, timezone } = useBusinessSettings()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const visibleModules = capabilities?.visibleModules ?? []
  const isHybridDashboard = visibleModules.includes("lodging") && visibleModules.includes("foodService")
  const requestedDashboard = searchParams.get("dashboard")
  const selectedDashboard = isHybridDashboard && requestedDashboard === "foodService"
    ? "foodService"
    : "hotel"
  const { progress: setupProgress, refreshSetupProgress } = useSetupProgress()
  const [data, setData] = useState<DashboardPayload | null>(null)
  const [setupCollapsed, setSetupCollapsed] = useState(false)
  const [dismissingSetup, setDismissingSetup] = useState(false)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const visibleActionItems = (data?.actionItems || []).filter((item) => (
    !item.href.startsWith("/owner/billing")
    || hasManagementArea(user, MANAGEMENT_ACCESS_AREAS.PAYMENTS_AND_BILLING)
  ))

  const fetchGenerationRef = useRef(0)
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)

  const fetchData = useCallback(async (isSilent = false) => {
    if (!user?.businessId) return
    const fetchGeneration = ++fetchGenerationRef.current
    if (!isSilent) setLoading(true)
    setPageError(null)
    try {
      const dashRes = await apiClient.get<DashboardPayload>("/owner/dashboard", {
        params: isHybridDashboard ? { dashboard: selectedDashboard } : undefined,
      })
      if (fetchGeneration === fetchGenerationRef.current) {
        setData(dashRes.data)
        setLastSyncedAt(new Date().toISOString())
      }
    } catch (err) {
      console.error("[Dashboard fetch error]", err)
      if (fetchGeneration === fetchGenerationRef.current) {
        setPageError("Dashboard data could not be loaded. Please try again.")
      }
    } finally {
      if (fetchGeneration === fetchGenerationRef.current) setLoading(false)
    }
  }, [isHybridDashboard, selectedDashboard, user?.businessId])

  const triggerDebouncedRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }
    debounceTimerRef.current = setTimeout(() => {
      fetchData(true)
    }, 1500)
  }, [fetchData])

  useEffect(() => {
    setData(null)
    setPageError(null)
    setLastSyncedAt(null)
    if (user?.businessId) void fetchData(false)
  }, [user?.businessId, selectedDashboard, fetchData])

  useEffect(() => {
    if (!isHybridDashboard || requestedDashboard === selectedDashboard) return
    const params = new URLSearchParams(searchParams.toString())
    params.set("dashboard", selectedDashboard)
    router.replace(`${pathname}?${params.toString()}`)
  }, [isHybridDashboard, pathname, requestedDashboard, router, searchParams, selectedDashboard])

  const selectDashboard = (dashboard: "hotel" | "foodService") => {
    if (!isHybridDashboard || dashboard === selectedDashboard) return
    const params = new URLSearchParams(searchParams.toString())
    params.set("dashboard", dashboard)
    router.push(`${pathname}?${params.toString()}`)
  }

  // Clean up debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [])

  // Operational Realtime SSE Subscription (debounced invalidation)
  const sseUrl = user?.businessId
    ? `/events?role=owner&businessId=${user.businessId}&permission=${MANAGER_PERMISSIONS.DASHBOARD_VIEW}`
    : ""

  const handleOperationalSseEvent = useCallback(() => {
    triggerDebouncedRefresh()
  }, [triggerDebouncedRefresh])

  const sseHandlers = useMemo(() => ({
    order_created: handleOperationalSseEvent,
    order_updated: handleOperationalSseEvent,
    waiter_call_created: handleOperationalSseEvent,
    waiter_call_updated: handleOperationalSseEvent,
    reservation_created: handleOperationalSseEvent,
    reservation_updated: handleOperationalSseEvent,
    reservation_checked_in: handleOperationalSseEvent,
    housekeeping_changed: handleOperationalSseEvent,
    service_points_changed: handleOperationalSseEvent,
    feedback_created: handleOperationalSseEvent,
  }), [handleOperationalSseEvent])

  const { connectionState } = useEventSource(sseUrl, sseHandlers, {
    onReconnect: () => {
      triggerDebouncedRefresh()
    }
  })

  useEffect(() => {
    if (!user?.businessId) return

    let rolloverTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleRolloverRefresh = () => {
      rolloverTimer = setTimeout(() => {
        void fetchData(true)
        scheduleRolloverRefresh()
      }, millisecondsUntilNextBusinessDay(timezone))
    }

    scheduleRolloverRefresh()
    return () => {
      if (rolloverTimer) clearTimeout(rolloverTimer)
    }
  }, [fetchData, timezone, user?.businessId])



  const dismissSetupGuide = async () => {
    if (!setupProgress?.complete) return

    try {
      setDismissingSetup(true)
      await apiClient.post<{ setupProgress: SetupProgress }>("/owner/setup-progress/dismiss")
      await refreshSetupProgress()
    } catch (err) {
      console.error("[Dismiss setup guide error]", err)
    } finally {
      setDismissingSetup(false)
    }
  }

  const userName = user?.name || "there"
  const businessName = user?.displayName || "your business"
  const dashboardTabs = isHybridDashboard ? (
    <nav className="border-t border-border px-4 sm:px-6" aria-label="Dashboard workspace">
      <div className="mx-auto flex max-w-7xl gap-1" role="tablist" aria-label="Dashboard views">
        {[
          { id: "hotel", label: "Accommodation" },
          { id: "foodService", label: "Food Service" },
        ].map((tab) => {
          const active = selectedDashboard === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`border-b-2 px-4 py-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              onClick={() => selectDashboard(tab.id as "hotel" | "foodService")}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
    </nav>
  ) : null
  const hybridDashboardHeader = isHybridDashboard ? (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
      <PageHeader
        className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6"
        title="Dashboard"
        titleClassName="text-xl tracking-normal"
        description={todayLabel(timezone)}
        descriptionClassName="mt-0 text-xs"
        action={<button onClick={() => void fetchData(false)} disabled={loading} className="p-2 border border-border rounded-lg transition-colors hover:bg-secondary disabled:opacity-40" title="Refresh" aria-label="Refresh Dashboard"><RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /></button>}
      />
      {dashboardTabs}
    </header>
  ) : null

  // Skeleton Initial Load
  if ((loading && !data) || (isHybridDashboard && data?.dashboardType !== selectedDashboard)) {
    return (
      <div className="min-h-screen bg-background pb-16">
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border">
          <PageHeader
            className="px-6 py-4 flex items-center justify-between gap-4"
            title="Dashboard"
            titleClassName="text-xl tracking-normal"
            description={todayLabel(timezone)}
            descriptionClassName="mt-0 text-xs"
            action={
              <button disabled className="p-2 border border-border rounded-lg opacity-40 hover:bg-transparent" aria-label="Refresh Dashboard">
                <RefreshCw className="w-4 h-4 animate-spin text-muted-foreground" />
              </button>
            }
          />
        </header>
        <div className="px-6 py-6 space-y-8 max-w-7xl mx-auto animate-pulse">
          <div className="h-[88px] bg-secondary/40 rounded-2xl w-full border border-border/50" />
          <div className="space-y-3">
            <div className="h-4 w-32 bg-secondary/40 rounded" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="h-32 bg-secondary/40 rounded-2xl border border-border/50" />
              <div className="h-32 bg-secondary/40 rounded-2xl border border-border/50" />
              <div className="h-32 bg-secondary/40 rounded-2xl border border-border/50" />
              <div className="h-32 bg-secondary/40 rounded-2xl border border-border/50" />
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="h-48 bg-secondary/40 rounded-2xl w-full border border-border/50" />
            <div className="lg:col-span-2 h-48 bg-secondary/40 rounded-2xl w-full border border-border/50" />
          </div>
        </div>
      </div>
    )
  }

  if (pageError && !data) {
    return (
      <div className="min-h-screen bg-background pb-16">
        <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
          <PageHeader className="px-4 py-4 sm:px-6" title="Dashboard" description="Dashboard data is unavailable" />
        </header>
        <div className="mx-auto flex min-h-80 max-w-xl flex-col items-center justify-center px-6 text-center">
          <AlertTriangle className="size-9 text-destructive" />
          <h1 className="mt-4 text-lg font-black text-foreground">Dashboard could not be loaded</h1>
          <p className="mt-2 text-sm text-muted-foreground">{pageError}</p>
          <button type="button" className="mt-5 rounded-lg border border-border px-4 py-2 text-sm font-bold hover:bg-secondary" onClick={() => void fetchData(false)}>Retry</button>
        </div>
      </div>
    )
  }

  if (data?.dashboardType === "hotel") {
    return (
      <HotelDashboard
        data={data as unknown as HotelDashboardPayload}
        userName={userName}
        businessName={businessName}
        loading={loading}
        connectionState={connectionState}
        lastUpdatedAt={lastSyncedAt}
        onRefresh={() => void fetchData(false)}
        setupProgress={setupProgress}
        setupCollapsed={setupCollapsed}
        dismissingSetup={dismissingSetup}
        onToggleSetup={() => setSetupCollapsed((value) => !value)}
        onDismissSetup={() => void dismissSetupGuide()}
        dashboardTabs={hybridDashboardHeader}
        hideHeader={isHybridDashboard}
      />
    )
  }

  const snap = data?.snapshot
  const health = data?.businessHealth
  const fp = currency

  // Health statuses
  const paymentsStatus: "green" | "yellow" | "red" = health?.onlinePayments === "active" ? "green" : "red"
  const billingStatus: "green" | "yellow" | "red" =
    health?.billing === "active" ? "green" : health?.billing === "past_due" ? "red" : "yellow"
  const canViewOrders = hasManagementPermission(user, MANAGER_PERMISSIONS.ORDERS_VIEW)
  const canViewFeedback = hasManagementPermission(user, MANAGER_PERMISSIONS.FEEDBACK_VIEW)
  const canViewServicePoints = hasManagementPermission(user, MANAGER_PERMISSIONS.SERVICE_POINTS_VIEW)
  const currentBusinessDay = businessDayKey(new Date(), timezone)
  const activityEvents = ((data?.activityFeed ?? []) as DashboardActivityEvent[])
    .filter((event) => currentBusinessDay !== null && businessDayKey(event.time, timezone) === currentBusinessDay)
    .sort((left, right) => new Date(right.time).getTime() - new Date(left.time).getTime())
  const activeServicePoints = data?.sessionOverview?.tables ?? []
  const hasHourlyRevenue = (data?.hourlyRevenue ?? []).some((point) => point.revenue > 0)
  const liveContext = snap?.activeOrders
    ? `${snap.activeOrders} active order${snap.activeOrders === 1 ? "" : "s"} need monitoring.`
    : visibleActionItems.length
      ? `${visibleActionItems.length} item${visibleActionItems.length === 1 ? "" : "s"} need attention.`
      : "Operations are up to date right now."
  const getActivityHref = (event: DashboardActivityEvent) => {
    if (event.type === "feedback" && canViewFeedback) return "/owner/feedback"
    if ((event.type === "order" || event.type === "payment") && canViewOrders) return "/owner/orders"
    return undefined
  }


  return (
    <div className="min-h-screen bg-background pb-16">
      {hybridDashboardHeader}
      {/* ── Sticky Header ────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border">
        <PageHeader
          className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6"
          title="Dashboard"
          titleClassName="text-xl tracking-normal"
          description={todayLabel(timezone)}
          descriptionClassName="mt-0 text-xs"
          action={
            <button
              onClick={() => fetchData(false)}
              disabled={loading}
              className="p-2 hover:bg-secondary rounded-lg transition-colors disabled:opacity-40 border border-border outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
              title="Refresh"
              aria-label="Refresh Dashboard"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          }
        />
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">

        {/* 1. Welcome Header */}
        <section className="overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-primary/10 via-card to-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-muted-foreground">{greeting(timezone)} 👋</p>
              <h2 className="mt-1 text-2xl font-black tracking-tight text-foreground sm:text-3xl">{businessName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Welcome back, {userName}. {liveContext}</p>
            </div>
            {snap && snap.activeOrders > 0 && (
              <div className="shrink-0 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl px-4 py-3 text-center">
                <p className="text-2xl font-black text-amber-600">{snap.activeOrders}</p>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Active Orders</p>
              </div>
            )}
          </div>
        </section>

        {/* 2. Guided Setup (Visible only if incomplete) */}
        {setupProgress && !setupProgress.dismissed && (
          <GuidedSetupChecklist
            progress={setupProgress}
            collapsed={setupCollapsed}
            dismissing={dismissingSetup}
            onToggleCollapsed={() => setSetupCollapsed((value) => !value)}
            onDismiss={dismissSetupGuide}
          />
        )}

        <section>
          <DashboardSectionHeading
            eyebrow="Business performance"
            title="Today at a glance"
            description="Verified business activity for the current operational day."
            className="mb-4"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <DashboardMetricCard
              label="Orders today"
              value={String(snap?.todayOrders ?? 0)}
              detail={snap?.activeOrders ? `${snap.activeOrders} active now` : "No active orders"}
              icon={ShoppingBag}
              tone="bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
            />
            <DashboardMetricCard
              label="Revenue today"
              value={formatPrice(snap?.todayRevenue ?? 0, fp)}
              detail="Paid orders, excluding tips"
              icon={DollarSign}
              tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              {hasHourlyRevenue ? <RevenueSparkline points={data?.hourlyRevenue ?? []} /> : null}
            </DashboardMetricCard>
            <DashboardMetricCard
              label={`${term.plural} served`}
              value={String(snap?.tablesServed ?? 0)}
              detail="Completed orders"
              icon={UtensilsCrossed}
              tone="bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
            />
            <DashboardMetricCard
              label="Menu items"
              value={String(snap?.totalMenuItems ?? 0)}
              detail="Current menu catalogue"
              icon={Package}
              tone="bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300"
            />
          </div>
        </section>

        {/* 4. Needs Attention & 5. Live Operations Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Needs Attention */}
          <section className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <DashboardSectionHeading
              title="Needs attention"
              description="Operational items that need action now."
              className="mb-5"
            />
            
            <div className="flex-1 flex flex-col gap-4">
              {!visibleActionItems.length && !((data?.reconciliationCount ?? 0) > 0) ? (
                <div className="flex flex-col items-center justify-center py-6 gap-2 my-auto text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-1" />
                  <p className="text-sm font-semibold text-foreground">You're all caught up.</p>
                  <p className="text-xs text-muted-foreground">No issues detected right now.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleActionItems.map((item, i) => {
                    const cfg = SEVERITY_CONFIG[item.severity as keyof typeof SEVERITY_CONFIG]
                    const Icon = cfg.icon
                    return (
                      <Link key={i} href={item.href} className={`group flex items-start gap-3 rounded-xl border p-3 outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${cfg.bg} ${cfg.border}`}>
                        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.iconColor}`} />
                        <p className={`text-xs font-medium flex-1 ${cfg.text}`}>{item.message}</p>
                        <ChevronRight className={`w-3.5 h-3.5 mt-0.5 shrink-0 opacity-60 group-hover:opacity-100 ${cfg.text}`} />
                      </Link>
                    )
                  })}
                </div>
              )}

              {/* Reconciliation Summary Card */}
              {(data?.reconciliationCount ?? 0) > 0 && (
                <Link href="/waitstaff/past-orders?status=needs_reconciliation" className="flex items-center justify-between p-4 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl hover:bg-red-100 dark:hover:bg-red-950/40 transition-colors group outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-red-500 mt-auto">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-red-700 dark:text-red-400">Reconciliation</h3>
                      <p className="text-xs text-red-600/80 dark:text-red-400/80 mt-0.5 break-words">{data?.reconciliationCount} unresolved historical issue{data?.reconciliationCount !== 1 ? 's' : ''}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-bold text-red-700 dark:text-red-400 shrink-0 pl-2">
                    Resolve <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              )}
            </div>
          </section>

          <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2 sm:p-6">
            <DashboardSectionHeading
              title="Live operations"
              description="Current guest-session activity across your service points."
              action={
                <button
                  onClick={() => fetchData(false)}
                  disabled={loading}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-bold text-muted-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:opacity-40"
                  aria-label="Refresh live operations"
                >
                  <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              }
            />
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border/70 bg-secondary/40 p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Active guest devices</p>
                <p className="mt-2 text-3xl font-black tracking-tight text-primary">{data?.sessionOverview?.activeSessionsNow ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border/70 bg-card p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Active {term.lowerPlural}</p>
                <p className="mt-2 text-3xl font-black tracking-tight text-foreground">{data?.sessionOverview?.activeTablesNow ?? 0}</p>
              </div>
            </div>
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Guest presence</p>
                {canViewServicePoints ? <Link href="/owner/service-points" className="text-xs font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">Manage {term.lowerPlural}</Link> : null}
              </div>
              {activeServicePoints.length ? (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Service points with active guest devices">
                  {activeServicePoints.slice(0, 4).map((servicePoint) => (
                    <li key={servicePoint.servicePointLabel} className="flex min-w-0 items-center justify-between gap-3 rounded-lg bg-secondary/30 px-3 py-2.5">
                      <span className="truncate text-sm font-bold text-foreground">{servicePoint.label || servicePoint.servicePointLabel}</span>
                      <span className="shrink-0 text-xs font-semibold text-muted-foreground">{servicePoint.activeDevices} device{servicePoint.activeDevices === 1 ? "" : "s"}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3 text-sm text-muted-foreground">No active guest sessions right now.</p>}
            </div>
          </section>
        </div>

        {/* 6. Quick Actions */}
        <section>
          <DashboardSectionHeading
            eyebrow="Take action"
            title="Quick actions"
            description="Open the operational workspace you need next."
            className="mb-4"
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { href: "/owner/menu", icon: UtensilsCrossed, label: "Menu", color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/20", permission: MANAGER_PERMISSIONS.MENU_VIEW, area: MANAGEMENT_ACCESS_AREAS.MENU },
              { href: "/owner/staff", icon: Users, label: "Staff", color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/20", permission: MANAGER_PERMISSIONS.STAFF_VIEW, area: MANAGEMENT_ACCESS_AREAS.STAFF_MANAGEMENT },
              { href: "/owner/orders", icon: ShoppingBag, label: "Orders", color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/20", permission: MANAGER_PERMISSIONS.ORDERS_VIEW, area: MANAGEMENT_ACCESS_AREAS.ORDERS },
              { href: "/owner/billing", icon: CreditCard, label: "Billing", color: "text-emerald-500", bg: "bg-emerald-50 dark:bg-emerald-950/20", permission: null, area: MANAGEMENT_ACCESS_AREAS.PAYMENTS_AND_BILLING },
              { href: "/owner/feedback", icon: MessageSquare, label: "Feedback", color: "text-pink-500", bg: "bg-pink-50 dark:bg-pink-950/20", permission: MANAGER_PERMISSIONS.FEEDBACK_VIEW, area: MANAGEMENT_ACCESS_AREAS.FEEDBACK },
              { href: "/owner/service-points", icon: Zap, label: "Service Points", color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-950/20", permission: MANAGER_PERMISSIONS.SERVICE_POINTS_VIEW, area: MANAGEMENT_ACCESS_AREAS.SERVICE_POINTS },
            ].filter((item) => {
              if (user?.role === "manager") return Boolean(item.permission && hasManagementPermission(user, item.permission))
              return hasManagementArea(user, item.area)
            })
              .map(({ href, icon: Icon, label, color, bg }) => (
              <Link
                key={href}
                href={href}
                className="flex flex-col items-center gap-2.5 p-4 bg-card border border-border rounded-2xl hover:border-primary/30 hover:shadow-sm transition-all group text-center outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:bg-secondary/30"
              >
                <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${color}`} />
                </div>
                <span className="text-xs font-semibold text-foreground">{label}</span>
              </Link>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2 sm:p-6">
            <DashboardSectionHeading
              title="Revenue today"
              description="Hourly paid-order revenue, excluding tips."
              action={<p className="text-lg font-black tracking-tight text-foreground">{formatPrice(snap?.todayRevenue ?? 0, fp)}</p>}
            />
            {hasHourlyRevenue ? (
              <div className="mt-5 h-52" role="img" aria-label="Hourly paid-order revenue for the current operational day">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.hourlyRevenue ?? []}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="hour"
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      interval={2}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickFormatter={(value) => value > 0 ? formatPrice(value, fp).split(".")[0] : ""}
                      tickLine={false}
                      axisLine={false}
                      width={58}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null
                        return (
                          <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-lg">
                            <p className="font-semibold text-foreground">{label}</p>
                            <p className="mt-1 text-muted-foreground">Revenue: <span className="font-bold text-primary">{formatPrice(Number(payload[0]?.value ?? 0), fp)}</span></p>
                          </div>
                        )
                      }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke="var(--primary)" strokeWidth={2.25} fill="url(#revGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="flex min-h-52 items-center justify-center rounded-xl border border-dashed border-border bg-secondary/20 px-5 text-center text-sm text-muted-foreground">Paid revenue will appear here as orders are completed.</div>}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <DashboardSectionHeading
              title="Live Activity"
              description="Real-time updates from your business."
              action={<DashboardConnectionStatus state={connectionState} />}
              className="mb-4"
            />
            <DashboardActivityTimeline
              events={activityEvents}
              emptyTitle="No live activity yet today"
              emptyDescription="New orders, payments, and guest feedback will appear here as they happen."
              getHref={getActivityHref}
              relativeTime={relativeTime}
              scrollable
            />
          </section>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2 sm:p-6">
            <DashboardSectionHeading
              title="Recent feedback"
              description="The latest guest feedback received by your business."
              action={canViewFeedback ? (
                <Link href="/owner/feedback" className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded-sm">
                  View All <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : null}
              className="mb-5"
            />
            {!data?.feedbackPreview?.length ? (
              <div className="flex flex-col items-center justify-center py-8 gap-2">
                <MessageSquare className="w-7 h-7 text-muted-foreground/30" />
                <p className="text-sm font-medium text-muted-foreground">No feedback yet.</p>
                <p className="text-xs text-muted-foreground">Customer reviews will appear here after orders are served.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.feedbackPreview.slice(0, 2).map((fb) => (
                  <div key={String(fb.id)} className="space-y-2 rounded-xl border border-border/60 bg-secondary/10 p-4">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`w-3.5 h-3.5 ${i < fb.rating ? "fill-yellow-400 text-yellow-400" : "fill-muted text-muted"}`} />
                      ))}
                    </div>
                    <p className="text-xs leading-relaxed text-foreground">
                      {fb.comment || <span className="italic text-muted-foreground">No comment provided.</span>}
                    </p>
                    <p className="text-[10px] text-muted-foreground">{relativeTime(fb.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <DashboardSectionHeading
              title="Business health"
              description="Payment, billing, and staff readiness."
              className="mb-4"
            />
            <div className="space-y-3">
              <div className="flex items-center justify-between py-2.5 border-b border-border/50">
                <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                  <CreditCard className="w-4 h-4 text-muted-foreground" />
                  Online Payments
                </div>
                <HealthBadge status={paymentsStatus} label={health?.onlinePayments === "active" ? "Active" : "Not Configured"} />
              </div>
              <div className="flex items-center justify-between py-2.5 border-b border-border/50">
                <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                  <DollarSign className="w-4 h-4 text-muted-foreground" />
                  Billing
                </div>
                <HealthBadge
                  status={billingStatus}
                  label={health?.billing === "active" ? "Active" : health?.billing === "past_due" ? "Past Due" : "Incomplete"}
                />
              </div>
              <div className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                  <Users className="w-4 h-4 text-muted-foreground" />
                  Staff Online
                </div>
                <HealthBadge
                  status={(health?.staffOnline ?? 0) > 0 ? "green" : "gray"}
                  label={`${health?.staffOnline ?? 0} online`}
                />
              </div>
            </div>
          </section>
        </div>

      </main>
    </div>
  )
}
