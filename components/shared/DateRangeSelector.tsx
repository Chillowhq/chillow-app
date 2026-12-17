"use client"

import { useEffect, useState } from "react"
import { Calendar, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"

export type CustomDateRange = {
  from: string
  to: string
}

export type StandardDateRangeValue =
  | "today"
  | "yesterday"
  | "7days"
  | "thisMonth"
  | "custom"

export type DateRangeSelectorOption<Value extends string> = {
  value: Value
  label: string
}

export const STANDARD_DATE_RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7days", label: "Last 7 days" },
  { value: "thisMonth", label: "This month" },
  { value: "custom", label: "Custom" },
] as const satisfies readonly DateRangeSelectorOption<StandardDateRangeValue>[]

type DateRangeSelectorProps<Value extends string> = {
  value: Value
  customRange: CustomDateRange
  options: readonly DateRangeSelectorOption<Value>[]
  customValue: Value
  onValueChange: (value: Value) => void
  onCustomRangeApply: (range: CustomDateRange) => void
  idPrefix: string
  ariaLabel?: string
  disabled?: boolean
  className?: string
}

export function DateRangeSelector<Value extends string>({
  value,
  customRange,
  options,
  customValue,
  onValueChange,
  onCustomRangeApply,
  idPrefix,
  ariaLabel = "Date range",
  disabled = false,
  className,
}: DateRangeSelectorProps<Value>) {
  const [customPickerOpen, setCustomPickerOpen] = useState(false)
  const [draftRange, setDraftRange] = useState<CustomDateRange>(customRange)

  useEffect(() => {
    if (customPickerOpen) setDraftRange(customRange)
  }, [customPickerOpen, customRange])

  const customRangeHasInvalidOrder = Boolean(
    draftRange.from && draftRange.to && draftRange.from > draftRange.to,
  )
  const canApplyCustomRange = Boolean(
    draftRange.from && draftRange.to && !customRangeHasInvalidOrder,
  )

  function applyCustomRange() {
    if (!canApplyCustomRange) return
    onCustomRangeApply(draftRange)
    setCustomPickerOpen(false)
  }

  return (
    <div
      className={cn(
        "min-w-0 max-w-full overflow-x-auto rounded-xl border border-border bg-card p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
      role="group"
      aria-label={ariaLabel}
    >
      <div className="flex min-w-max items-center gap-1">
        {options.map((option) => {
          if (option.value === customValue) {
            return (
              <Popover
                key={option.value}
                open={customPickerOpen}
                onOpenChange={setCustomPickerOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    aria-pressed={value === customValue}
                    aria-label="Choose a custom date range"
                    className={cn(
                      "min-h-9 shrink-0 gap-1.5 px-3 text-xs font-semibold",
                      value === customValue
                        ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Calendar className="size-3.5" aria-hidden="true" />
                    {option.label}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-[min(20rem,calc(100vw-2rem))] space-y-4 rounded-xl p-4"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                    <h2 className="text-sm font-bold">Select custom range</h2>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setCustomPickerOpen(false)}
                      aria-label="Close custom date range"
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-2">
                      <label
                        htmlFor={`${idPrefix}-date-from`}
                        className="text-xs font-semibold text-muted-foreground"
                      >
                        From
                      </label>
                      <Input
                        id={`${idPrefix}-date-from`}
                        type="date"
                        value={draftRange.from}
                        max={draftRange.to || undefined}
                        onChange={(event) =>
                          setDraftRange((current) => ({
                            ...current,
                            from: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor={`${idPrefix}-date-to`}
                        className="text-xs font-semibold text-muted-foreground"
                      >
                        To
                      </label>
                      <Input
                        id={`${idPrefix}-date-to`}
                        type="date"
                        value={draftRange.to}
                        min={draftRange.from || undefined}
                        onChange={(event) =>
                          setDraftRange((current) => ({
                            ...current,
                            to: event.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  {customRangeHasInvalidOrder ? (
                    <p className="text-xs font-medium text-destructive" role="alert">
                      The end date must be on or after the start date.
                    </p>
                  ) : null}

                  <Button
                    type="button"
                    className="w-full"
                    disabled={!canApplyCustomRange}
                    onClick={applyCustomRange}
                  >
                    Apply range
                  </Button>
                </PopoverContent>
              </Popover>
            )
          }

          return (
            <Button
              key={option.value}
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-pressed={value === option.value}
              className={cn(
                "min-h-9 shrink-0 px-3 text-xs font-semibold",
                value === option.value
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              onClick={() => {
                onValueChange(option.value)
                setCustomPickerOpen(false)
              }}
            >
              {option.label}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
