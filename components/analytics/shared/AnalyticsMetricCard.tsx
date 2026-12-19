import type { ReactNode } from "react"
import { MetricInfoTooltip } from "@/components/shared/MetricInfoTooltip"

type AnalyticsMetricCardProps = {
  icon: ReactNode
  iconClassName: string
  value: ReactNode
  label: string
  meta?: ReactNode
  info?: string
}

export function AnalyticsMetricCard({
  icon,
  iconClassName,
  value,
  label,
  meta,
  info,
}: AnalyticsMetricCardProps) {
  return (
    <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
      <div className="mb-3 flex flex-col items-center gap-2 text-center">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconClassName}`}
        >
          {icon}
        </div>
        {meta ? <div className="text-center">{meta}</div> : null}
      </div>
      <p className="text-center text-2xl font-black text-foreground">{value}</p>
      <p className="mt-1 inline-flex items-center justify-center gap-1 text-center text-xs text-muted-foreground">
        {label}
        {info ? <MetricInfoTooltip label={label} content={info} /> : null}
      </p>
    </div>
  )
}
