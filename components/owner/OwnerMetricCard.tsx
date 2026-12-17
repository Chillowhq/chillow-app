import type { ReactNode } from "react"

type OwnerMetricCardProps = {
  icon: ReactNode
  iconClassName: string
  value: ReactNode
  label: string
  meta?: ReactNode
}

/** CDS metric card for owner surfaces; Analytics keeps its independent card. */
export function OwnerMetricCard({ icon, iconClassName, value, label, meta }: OwnerMetricCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className={`flex size-10 items-center justify-center rounded-xl ${iconClassName}`}>
          {icon}
        </div>
        {meta}
      </div>
      <p className="cds-kpi-value text-foreground">{value}</p>
      <p className="cds-kpi-label mt-1 text-muted-foreground">{label}</p>
    </div>
  )
}
