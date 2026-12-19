"use client"

import type { ReactNode } from "react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

type GuestDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  contentClassName?: string
}

/** Shared controlled dialog foundation for customer-facing guest overlays. */
export function GuestDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  contentClassName,
}: GuestDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border-border bg-card text-card-foreground p-0 sm:max-w-sm",
          contentClassName,
        )}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {description ? <DialogDescription className="sr-only">{description}</DialogDescription> : null}
        {children}
      </DialogContent>
    </Dialog>
  )
}
