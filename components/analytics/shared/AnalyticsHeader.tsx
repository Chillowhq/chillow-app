"use client"

import type {
  OwnerAnalyticsCustomRange,
  OwnerAnalyticsRange,
} from "@/types/owner-analytics"
import { AnalyticsRefreshControl } from "./AnalyticsRefreshControl"
import { AnalyticsRangeSelector } from "./AnalyticsRangeSelector"

type AnalyticsHeaderProps = {
  range: OwnerAnalyticsRange
  customRange: OwnerAnalyticsCustomRange
  onRangeChange: (range: OwnerAnalyticsRange) => void
  onCustomRangeChange: (range: OwnerAnalyticsCustomRange) => void
  onRefresh: () => void
  refreshing: boolean
  lastUpdated: Date | null
  timezone?: string
}

export function AnalyticsHeader({
  range,
  customRange,
  onRangeChange,
  onCustomRangeChange,
  onRefresh,
  refreshing,
  lastUpdated,
  timezone,
}: AnalyticsHeaderProps) {
  return (
    <header className="sticky top-0 lg:top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border">
      <div className="px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Analytics
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground lg:whitespace-nowrap">
              Historical reporting &amp; business insights
            </p>
          </div>

          <AnalyticsRefreshControl
            lastUpdated={lastUpdated}
            onRefresh={onRefresh}
            refreshing={refreshing}
            timezone={timezone}
          />
        </div>

        <div className="mt-4 min-w-0 max-w-full">
          <AnalyticsRangeSelector
            range={range}
            customRange={customRange}
            onRangeChange={onRangeChange}
            onCustomRangeChange={onCustomRangeChange}
          />
        </div>
      </div>
    </header>
  )
}
