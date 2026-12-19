"use client"

import { createPortal } from "react-dom"
import { useId, useRef, useState } from "react"
import { Info } from "lucide-react"
import { cn } from "@/lib/utils"

type MetricInfoTooltipProps = {
  label: string
  content: string
  className?: string
}

export function MetricInfoTooltip({ label, content, className }: MetricInfoTooltipProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const tooltipId = useId()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ left: number; top: number; placement: "above" | "below" } | null>(null)

  const showTooltip = () => {
    const trigger = triggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const width = 256
    const margin = 8
    const left = Math.min(
      Math.max(margin, rect.left),
      Math.max(margin, window.innerWidth - width - margin),
    )
    const placement = rect.top >= 88 ? "above" : "below"

    setPosition({
      left,
      top: placement === "above" ? rect.top - margin : rect.bottom + margin,
      placement,
    })
    setOpen(true)
  }

  const hideTooltip = () => {
    setOpen(false)
    setPosition(null)
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`About ${label}`}
        aria-describedby={open ? tooltipId : undefined}
        onPointerEnter={showTooltip}
        onPointerLeave={hideTooltip}
        onFocus={showTooltip}
        onBlur={hideTooltip}
        onPointerDown={(event) => event.preventDefault()}
        onClick={(event) => event.preventDefault()}
        className={cn("inline-flex min-h-6 min-w-6 items-center justify-center rounded-full border border-border/70 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none", className)}
      >
        <Info className="size-3.5" aria-hidden="true" />
      </button>
      {open && position && typeof document !== "undefined"
        ? createPortal(
            <div
              id={tooltipId}
              role="tooltip"
              className={cn(
                "pointer-events-none fixed z-[100] w-64 rounded-md border border-border bg-popover p-3 text-xs leading-relaxed text-popover-foreground shadow-popover",
                position.placement === "above" ? "-translate-y-full" : "",
              )}
              style={{ left: position.left, top: position.top }}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
