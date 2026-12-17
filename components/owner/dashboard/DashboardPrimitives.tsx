import Link from "next/link"
import type { ReactNode } from "react"
import { Activity, CircleAlert, CreditCard, MessageSquare, Radio, ShoppingBag, WifiOff, type LucideIcon } from "lucide-react"
import type { EventSourceConnectionState } from "@/hooks/use-event-source"
import { cn } from "@/lib/utils"

export type DashboardActivityEvent = {
  type: string
  message: string
  sub?: string
  time: string
}

type DashboardMetricCardProps = {
  label: string
  value: string
  detail?: string
  icon: LucideIcon
  tone: string
  href?: string
  children?: ReactNode
}

export function DashboardMetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  href,
  children,
}: DashboardMetricCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", tone)}>
          <Icon className="size-5" aria-hidden="true" />
        </div>
        {children ? <div className="h-9 min-w-20 flex-1">{children}</div> : null}
      </div>
      <div className="mt-5 min-w-0">
        <p className="cds-kpi-value text-foreground">{value}</p>
        <p className="cds-kpi-label mt-1 text-foreground">{label}</p>
        {detail ? <p className="cds-supporting-text mt-1 text-muted-foreground">{detail}</p> : null}
      </div>
    </>
  )

  const className = "flex min-h-40 flex-col rounded-xl border border-border bg-card p-4 shadow-card transition-colors sm:p-5"

  return href ? (
    <Link
      href={href}
      className={cn(className, "outline-none hover:border-primary/40 hover:bg-primary/[0.02] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2")}
    >
      {content}
    </Link>
  ) : <div className={className}>{content}</div>
}

export function DashboardSectionHeading({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="cds-supporting-text font-semibold uppercase tracking-[0.12em] text-muted-foreground">{eyebrow}</p> : null}
        <h2 className={cn("text-foreground", eyebrow ? "cds-section-heading mt-1" : "cds-card-heading")}>{title}</h2>
        {description ? <p className="cds-supporting-text mt-1 leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

const connectionConfig: Record<EventSourceConnectionState, {
  label: string
  icon: LucideIcon
  className: string
}> = {
  connected: {
    label: "Live",
    icon: Radio,
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300",
  },
  connecting: {
    label: "Connecting",
    icon: Activity,
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300",
  },
  reconnecting: {
    label: "Reconnecting",
    icon: Activity,
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300",
  },
  disconnected: {
    label: "Offline",
    icon: WifiOff,
    className: "border-border bg-secondary text-muted-foreground",
  },
}

export function DashboardConnectionStatus({
  state,
  updatedLabel,
}: {
  state: EventSourceConnectionState
  updatedLabel?: string
}) {
  const config = connectionConfig[state]
  const Icon = config.icon

  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <span
        className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold", config.className)}
        title={`Live connection: ${config.label}`}
      >
        {state === "connected" ? (
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/75 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
        ) : <Icon className={cn("size-3", state !== "disconnected" ? "animate-pulse motion-reduce:animate-none" : "")} aria-hidden="true" />}
        {config.label}
      </span>
      {updatedLabel ? <span className="hidden text-xs text-muted-foreground sm:inline">{updatedLabel}</span> : null}
    </div>
  )
}

function activityConfig(type: string) {
  if (type === "payment") return { icon: CreditCard, className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" }
  if (type === "feedback") return { icon: MessageSquare, className: "bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300" }
  if (type === "order") return { icon: ShoppingBag, className: "bg-primary/10 text-primary" }
  return { icon: CircleAlert, className: "bg-secondary text-muted-foreground" }
}

export function DashboardActivityTimeline({
  events,
  emptyTitle,
  emptyDescription,
  getHref,
  relativeTime,
  scrollable = false,
}: {
  events: DashboardActivityEvent[]
  emptyTitle: string
  emptyDescription?: string
  getHref?: (event: DashboardActivityEvent) => string | undefined
  relativeTime: (time: string) => string
  scrollable?: boolean
}) {
  if (!events.length) {
    return (
      <div className="flex min-h-44 flex-col items-center justify-center px-4 py-8 text-center">
        <Activity className="size-7 text-muted-foreground/40" aria-hidden="true" />
        <p className="mt-3 text-sm font-bold text-foreground">{emptyTitle}</p>
        {emptyDescription ? <p className="mt-1 text-xs text-muted-foreground">{emptyDescription}</p> : null}
      </div>
    )
  }

  return (
    <ol
      className={cn("space-y-0", scrollable ? "max-h-[22rem] overflow-y-auto pr-2" : "")}
      aria-label="Recent business activity"
    >
      {events.map((event, index) => {
        const config = activityConfig(event.type)
        const Icon = config.icon
        const href = getHref?.(event)
        const body = (
          <>
            <span className={cn("relative z-10 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", config.className)}>
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 pb-5">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-sm font-bold leading-snug text-foreground">{event.message}</span>
                <time className="shrink-0 text-[11px] text-muted-foreground" dateTime={event.time}>{relativeTime(event.time)}</time>
              </span>
              {event.sub ? <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{event.sub}</span> : null}
            </span>
          </>
        )

        return (
          <li key={`${event.time}-${event.type}-${event.message}`} className="relative flex gap-3">
            {index < events.length - 1 ? <span className="absolute left-4 top-8 h-[calc(100%-1rem)] w-px bg-border" aria-hidden="true" /> : null}
            {href ? (
              <Link href={href} className="flex min-w-0 flex-1 gap-3 rounded-xl px-1 outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                {body}
              </Link>
            ) : <div className="flex min-w-0 flex-1 gap-3 px-1">{body}</div>}
          </li>
        )
      })}
    </ol>
  )
}
