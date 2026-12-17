"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import {
  AlertTriangle,
  BedDouble,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  DollarSign,
  DoorOpen,
  RefreshCw,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react"
import GuidedSetupChecklist, { type SetupProgress } from "@/components/owner/GuidedSetupChecklist"
import {
  DashboardConnectionStatus,
  DashboardMetricCard,
  DashboardSectionHeading,
} from "@/components/owner/dashboard/DashboardPrimitives"
import { PageHeader } from "@/components/shared/PageHeader"
import { Button } from "@/components/ui/button"
import type { EventSourceConnectionState } from "@/hooks/use-event-source"
import { formatPrice } from "@/lib/localization"
import type { HotelDashboardPayload } from "@/types/owner-dashboard"

type Props = {
  data: HotelDashboardPayload
  userName: string
  businessName: string
  loading: boolean
  connectionState: EventSourceConnectionState
  lastUpdatedAt: string | null
  onRefresh: () => void
  setupProgress: SetupProgress | null
  setupCollapsed: boolean
  dismissingSetup: boolean
  onToggleSetup: () => void
  onDismissSetup: () => void
  dashboardTabs?: ReactNode
  hideHeader?: boolean
}

const severityClasses = {
  error: "border-destructive/30 bg-destructive/10 text-destructive",
  warning: "border-warning/30 bg-warning/10 text-warning-foreground",
  info: "border-info/30 bg-info/10 text-info",
}

function formatCents(cents: number, currency: string | null) {
  return formatPrice(cents / 100, currency || "EUR")
}

function formatBusinessDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00.000Z`))
}

function greeting(timezone: string) {
  try {
    const hour = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: timezone })
      .formatToParts(new Date())
      .find((part) => part.type === "hour")?.value
    if (Number(hour) < 12) return "Good morning"
    if (Number(hour) < 17) return "Good afternoon"
  } catch {
    if (new Date().getHours() < 12) return "Good morning"
    if (new Date().getHours() < 17) return "Good afternoon"
  }
  return "Good evening"
}

function relativeTime(iso: string) {
  const difference = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (difference < 60) return "Updated just now"
  if (difference < 3600) return `Updated ${Math.floor(difference / 60)}m ago`
  return `Updated ${Math.floor(difference / 3600)}h ago`
}

function HotelKpiCard({
  label,
  value,
  detail,
  href,
  icon,
  tone,
}: {
  label: string
  value: string
  detail: string
  href?: string
  icon: LucideIcon
  tone: string
}) {
  return <DashboardMetricCard label={label} value={value} detail={detail} href={href} icon={icon} tone={tone} />
}

function RestrictedCard({ label, icon: Icon }: { label: string; icon: LucideIcon }) {
  return (
    <div className="flex min-h-40 flex-col rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
      <div className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Icon className="size-5" aria-hidden="true" /></div>
      <div className="mt-5"><p className="cds-card-heading text-foreground">{label}</p><p className="cds-supporting-text mt-1 text-muted-foreground">Not available for your role.</p></div>
    </div>
  )
}

export function HotelDashboard({
  data,
  userName,
  businessName,
  loading,
  connectionState,
  lastUpdatedAt,
  onRefresh,
  setupProgress,
  setupCollapsed,
  dismissingSetup,
  onToggleSetup,
  onDismissSetup,
  dashboardTabs,
  hideHeader = false,
}: Props) {
  const { access, operations, housekeeping, financialSummary, foodService } = data
  const quickActions = [
    access.reservations ? { href: "/owner/reservations", label: "Hotel bookings", icon: CalendarDays } : null,
    access.housekeeping ? { href: "/housekeeping", label: "Housekeeping", icon: Sparkles } : null,
    access.servicePoints ? { href: "/owner/service-points?view=rooms", label: "Room setup", icon: DoorOpen } : null,
    access.transactions ? { href: "/owner/transactions", label: "Payments", icon: DollarSign } : null,
    access.staff ? { href: "/owner/staff", label: "Staff", icon: Users } : null,
    access.billing ? { href: "/owner/billing", label: "Billing", icon: CreditCard } : null,
  ].filter(Boolean) as { href: string; label: string; icon: LucideIcon }[]
  const operationalSummary = operations?.arrivals.remaining
    ? `${operations.arrivals.remaining} arrival${operations.arrivals.remaining === 1 ? "" : "s"} still need check-in.`
    : housekeeping?.roomsNeedingCleaning
      ? `${housekeeping.roomsNeedingCleaning} room${housekeeping.roomsNeedingCleaning === 1 ? "" : "s"} need cleaning.`
      : "Today’s arrivals, departures, and room readiness are in view."

  return (
    <div className="min-h-screen bg-background pb-16">
      {dashboardTabs}
      {!hideHeader ? <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <PageHeader
          className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6"
          title="Hotel Dashboard"
          titleClassName="text-xl tracking-normal"
          description={`${formatBusinessDate(data.businessDate)} · ${data.timezone}`}
          descriptionClassName="mt-0 text-xs"
          action={<Button type="button" size="icon" variant="outline" onClick={onRefresh} disabled={loading} title="Refresh hotel dashboard" aria-label="Refresh hotel dashboard"><RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /></Button>}
        />
      </header> : null}

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-border bg-gradient-to-r from-primary/10 via-card to-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-bold text-primary">Hotel operations</p>
              <h1 className="cds-page-title mt-1 text-foreground sm:text-3xl">{businessName}</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{greeting(data.timezone)}, {userName}. {operationalSummary}</p>
              <p className="mt-2 text-xs font-medium text-muted-foreground">{formatBusinessDate(data.businessDate)}</p>
            </div>
            <DashboardConnectionStatus state={connectionState} updatedLabel={lastUpdatedAt ? relativeTime(lastUpdatedAt) : undefined} />
          </div>
        </section>

        {setupProgress && !setupProgress.dismissed ? <GuidedSetupChecklist progress={setupProgress} collapsed={setupCollapsed} dismissing={dismissingSetup} onToggleCollapsed={onToggleSetup} onDismiss={onDismissSetup} /> : null}

        <section>
          <DashboardSectionHeading eyebrow="Business performance" title="Today at a glance" description="Current arrivals, departures, room occupancy, and readiness." className="mb-4" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {operations ? <HotelKpiCard label="Arrivals today" value={String(operations.arrivals.scheduled)} detail={operations.arrivals.remaining ? `${operations.arrivals.remaining} still to check in` : "All arrivals checked in"} href="/owner/reservations" icon={CalendarDays} tone="bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" /> : <RestrictedCard label="Arrivals today" icon={CalendarDays} />}
            {operations ? <HotelKpiCard label="Departures today" value={String(operations.departures.scheduled)} detail={operations.departures.remaining ? `${operations.departures.remaining} still to check out` : "All departures checked out"} href="/owner/reservations" icon={DoorOpen} tone="bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300" /> : <RestrictedCard label="Departures today" icon={DoorOpen} />}
            {operations ? <HotelKpiCard label="Rooms currently occupied" value={String(operations.roomInventory.occupiedRooms)} detail={`${operations.roomInventory.eligibleRooms} eligible rooms`} href="/owner/reservations" icon={BedDouble} tone="bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300" /> : <RestrictedCard label="Rooms currently occupied" icon={BedDouble} />}
            {housekeeping ? <HotelKpiCard label="Rooms needing cleaning" value={String(housekeeping.roomsNeedingCleaning)} detail={housekeeping.urgentTasks ? `${housekeeping.urgentTasks} urgent task${housekeeping.urgentTasks === 1 ? "" : "s"}` : "Housekeeping queue"} href="/housekeeping" icon={Sparkles} tone="bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" /> : <RestrictedCard label="Rooms needing cleaning" icon={Sparkles} />}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <DashboardSectionHeading title="Needs attention" description="Important reservation, housekeeping, and billing items." className="mb-5" />
            {data.actionItems.length ? <div className="space-y-2">{data.actionItems.map((item) => <Link key={`${item.type}-${item.message}`} href={item.href} className={`flex items-start gap-3 rounded-xl border p-3 text-sm font-semibold outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${severityClasses[item.severity]}`}><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{item.message}</span></Link>)}</div> : <div className="flex min-h-48 flex-col items-center justify-center px-4 text-center"><CheckCircle2 className="size-8 text-emerald-500" aria-hidden="true" /><p className="mt-3 text-sm font-bold text-foreground">You&apos;re all caught up.</p><p className="mt-1 text-xs text-muted-foreground">No authorized issues need attention right now.</p></div>}
          </section>
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2 sm:p-6">
            <DashboardSectionHeading title="Today&apos;s hotel operations" description="Progress through arrivals, departures, occupancy, and housekeeping." />
            {operations ? <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div className="rounded-xl bg-secondary/35 p-4"><dt className="text-xs text-muted-foreground">Arrivals checked in</dt><dd className="mt-2 text-2xl font-black tracking-tight text-foreground">{operations.arrivals.checkedIn}/{operations.arrivals.scheduled}</dd></div><div className="rounded-xl bg-secondary/35 p-4"><dt className="text-xs text-muted-foreground">Departures checked out</dt><dd className="mt-2 text-2xl font-black tracking-tight text-foreground">{operations.departures.checkedOut}/{operations.departures.scheduled}</dd></div><div className="rounded-xl bg-secondary/35 p-4"><dt className="text-xs text-muted-foreground">Eligible rooms</dt><dd className="mt-2 text-2xl font-black tracking-tight text-foreground">{operations.roomInventory.eligibleRooms}</dd></div><div className="rounded-xl bg-secondary/35 p-4"><dt className="text-xs text-muted-foreground">Not currently occupied</dt><dd className="mt-2 text-2xl font-black tracking-tight text-foreground">{operations.roomInventory.notCurrentlyOccupiedRooms}</dd></div></dl> : <p className="mt-5 text-sm text-muted-foreground">Reservation operations are not available for your role.</p>}
            {housekeeping ? <p className="mt-5 border-t border-border pt-4 text-sm leading-relaxed text-muted-foreground"><span className="font-bold text-foreground">Housekeeping:</span> {housekeeping.roomsNeedingCleaning} need cleaning · {housekeeping.urgentTasks} urgent · {housekeeping.unresolvedInventoryExceptions} inventory exception{housekeeping.unresolvedInventoryExceptions === 1 ? "" : "s"}</p> : null}
          </section>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2 sm:p-6">
            <DashboardSectionHeading title="Hotel financial summary" description="Verified reservation payments collected during the hotel&apos;s local calendar day." />
            {financialSummary ? <dl className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-secondary/35 p-4"><dt className="text-xs text-muted-foreground">Paid booking revenue</dt><dd className="mt-2 text-2xl font-black tracking-tight text-foreground">{formatCents(financialSummary.paidBookingRevenueCents, data.currency)}</dd></div><div className="rounded-xl bg-secondary/35 p-4"><dt className="text-xs text-muted-foreground">Paid bookings</dt><dd className="mt-2 text-2xl font-black tracking-tight text-foreground">{financialSummary.paidBookingCount}</dd></div><div className="rounded-xl bg-secondary/35 p-4"><dt className="text-xs text-muted-foreground">Active pending payments</dt><dd className="mt-2 text-2xl font-black tracking-tight text-foreground">{financialSummary.pendingReservationPaymentCount ?? "—"}</dd></div></dl> : <p className="mt-5 text-sm text-muted-foreground">Financial information is not available for your role.</p>}
          </section>
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <DashboardSectionHeading title="Quick actions" description="Open a permitted hotel workspace." />
            {quickActions.length ? <div className="mt-4 grid grid-cols-2 gap-2">{quickActions.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border p-3 text-center text-xs font-bold text-foreground outline-none transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Icon className="size-4 text-primary" aria-hidden="true" />{label}</Link>)}</div> : <p className="mt-4 text-sm text-muted-foreground">No additional workspaces are available for your role.</p>}
            {data.businessHealth ? <div className="mt-5 border-t border-border pt-4"><p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Business health</p><div className="mt-3 space-y-2 text-sm"><div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">Online payments</span><span className={data.businessHealth.onlinePayments === "active" ? "font-bold text-emerald-700 dark:text-emerald-300" : "font-bold text-amber-700 dark:text-amber-300"}>{data.businessHealth.onlinePayments === "active" ? "Active" : "Not configured"}</span></div><div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">Billing</span><span className={data.businessHealth.billing === "active" ? "font-bold text-emerald-700 dark:text-emerald-300" : "font-bold text-amber-700 dark:text-amber-300"}>{data.businessHealth.billing === "active" ? "Active" : data.businessHealth.billing === "past_due" ? "Past due" : "Incomplete"}</span></div></div></div> : null}
          </section>
        </div>

        {!dashboardTabs && foodService ? <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"><DashboardSectionHeading title="Food service" description="This is separate from hotel booking revenue." /><div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-secondary/35 p-4"><p className="text-2xl font-black tracking-tight text-foreground">{foodService.todayOrders ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">Orders today</p></div><div className="rounded-xl bg-secondary/35 p-4"><p className="text-2xl font-black tracking-tight text-foreground">{foodService.activeOrders ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">Active orders</p></div><div className="rounded-xl bg-secondary/35 p-4"><p className="text-2xl font-black tracking-tight text-foreground">{foodService.paidRevenueCents === null ? "—" : formatCents(foodService.paidRevenueCents, data.currency)}</p><p className="mt-1 text-xs text-muted-foreground">Paid food revenue</p></div></div></section> : null}
      </main>
    </div>
  )
}
