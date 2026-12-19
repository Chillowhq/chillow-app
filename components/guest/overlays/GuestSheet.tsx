"use client"

import type { CSSProperties, ReactNode } from "react"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { useCustomerTheme } from "@/components/providers/customer-theme-provider"
import { cn } from "@/lib/utils"

type GuestSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  contentClassName?: string
  contentStyle?: CSSProperties
  showCloseButton?: boolean
}

/** Shared controlled bottom-sheet foundation for customer-facing guest surfaces. */
export function GuestSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  contentClassName,
  contentStyle,
  showCloseButton = true,
}: GuestSheetProps) {
  const { themeVars } = useCustomerTheme()

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={showCloseButton}
        style={{ ...themeVars, ...contentStyle }}
        className={cn(
          "max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-t-2xl border-border bg-background text-foreground pb-[env(safe-area-inset-bottom)] motion-reduce:transition-none",
          contentClassName,
        )}
      >
        <SheetTitle className="sr-only">{title}</SheetTitle>
        {description ? <SheetDescription className="sr-only">{description}</SheetDescription> : null}
        {children}
      </SheetContent>
    </Sheet>
  )
}
