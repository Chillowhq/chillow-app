"use client"

import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatTime } from "@/lib/localization"

type AnalyticsRefreshControlProps = {
  lastUpdated: Date | null
  onRefresh: () => void
  refreshing: boolean
  timezone?: string
  label?: string
}

export function AnalyticsRefreshControl({
  lastUpdated,
  onRefresh,
  refreshing,
  timezone,
  label = "analytics",
}: AnalyticsRefreshControlProps) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div className="min-w-[4.5rem] text-right" aria-live="polite">
        <p className="text-[10px] text-muted-foreground">Updated</p>
        <p className="font-mono text-xs tabular-nums text-foreground">
          {lastUpdated ? formatTime(lastUpdated, timezone) : "—"}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label={`Refresh ${label}`}
        aria-busy={refreshing}
        className="min-w-[6.25rem] justify-center"
      >
        <RefreshCw
          className={refreshing ? "animate-spin" : undefined}
          aria-hidden="true"
        />
        Refresh
      </Button>
      <span className="sr-only" aria-live="polite">
        {refreshing ? "Refreshing analytics" : ""}
      </span>
    </div>
  )
}
