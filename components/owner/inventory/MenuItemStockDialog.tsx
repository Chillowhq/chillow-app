"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, Loader2 } from "lucide-react"
import { toast } from "sonner"
import apiClient from "@/lib/axios-config"
import {
  getInventoryApiError,
  getInventoryDuplicateSignal,
  INVENTORY_TRACKING_UNIT_OPTIONS,
} from "@/lib/inventory"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type {
  InventoryDuplicateSignal,
  InventoryRecipeMenuCandidate,
  InventoryTrackingUnit,
} from "@/types/inventory"

type SimpleStockSetupResponse = {
  item: InventoryRecipeMenuCandidate
  replayed: boolean
}

type MenuItemStockDialogProps = {
  item: InventoryRecipeMenuCandidate | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onCompleted: (item: InventoryRecipeMenuCandidate) => void
}

const SIMPLE_STOCK_UNITS = new Set<InventoryTrackingUnit>([
  "piece",
  "bottle",
  "can",
  "pack",
  "portion",
])

const SIMPLE_STOCK_UNIT_OPTIONS = INVENTORY_TRACKING_UNIT_OPTIONS.filter((option) =>
  SIMPLE_STOCK_UNITS.has(option.value),
)

function createIdempotencyKey() {
  return globalThis.crypto?.randomUUID?.()
    ? `menu-simple-stock-${globalThis.crypto.randomUUID()}`
    : `menu-simple-stock-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function parseNonNegativeInteger(value: string, fieldLabel: string) {
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized)) {
    throw new Error(`${fieldLabel} must be a whole number of zero or more.`)
  }
  const parsed = Number(normalized)
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`${fieldLabel} is too large.`)
  }
  return parsed
}

export function MenuItemStockDialog({ item, open, onOpenChange, onCompleted }: MenuItemStockDialogProps) {
  const [stockUnit, setStockUnit] = useState<InventoryTrackingUnit>("portion")
  const [openingQuantity, setOpeningQuantity] = useState("0")
  const [lowStockThreshold, setLowStockThreshold] = useState("5")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [duplicateSignal, setDuplicateSignal] = useState<InventoryDuplicateSignal | null>(null)
  const creationKeyRef = useRef("")

  useEffect(() => {
    if (!open || !item) return
    const existingUnit = item.inventory?.unit
    setStockUnit(existingUnit && SIMPLE_STOCK_UNITS.has(existingUnit) ? existingUnit : "portion")
    setOpeningQuantity("0")
    setLowStockThreshold("5")
    setError(null)
    setDuplicateSignal(null)
    creationKeyRef.current = createIdempotencyKey()
  }, [item, open])

  const displayName = item?.name || "this menu item"
  const isReenablingPausedStock = item?.inventory?.mode === "simple" && item.inventory.mappingStatus === "disabled"
  const selectedDuplicateLabel = useMemo(() => {
    if (!duplicateSignal) return null
    const category = duplicateSignal.candidate.category || "Uncategorized"
    return `${duplicateSignal.candidate.name} · ${category}`
  }, [duplicateSignal])

  const submit = async (resolution?: {
    inventoryItemId?: string
    reactivateInventoryItem?: boolean
    allowCategoryVariant?: boolean
  }) => {
    if (!item) return
    const menuItemId = item._id || item.id
    if (!menuItemId) {
      setError("This menu item cannot be identified for stock setup.")
      return
    }

    let parsedOpeningQuantity: number
    let parsedLowStockThreshold: number
    try {
      parsedOpeningQuantity = parseNonNegativeInteger(openingQuantity, "Starting quantity")
      parsedLowStockThreshold = parseNonNegativeInteger(lowStockThreshold, "Low-stock alert")
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : "Check the stock values.")
      return
    }

    if (isReenablingPausedStock && parsedOpeningQuantity !== 0) {
      setError("This paused stock record keeps its existing balance. Re-enable it with a starting quantity of zero, then adjust it if needed.")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const response = await apiClient.post<SimpleStockSetupResponse>(
        `/owner/inventory/simple-stock/menu-items/${encodeURIComponent(menuItemId)}/setup`,
        {
          stockUnit,
          openingQuantity: parsedOpeningQuantity,
          lowStockThreshold: parsedLowStockThreshold,
          ...resolution,
        },
        { headers: { "Idempotency-Key": creationKeyRef.current || createIdempotencyKey() } },
      )
      toast.success(response.data.replayed ? "Stock setup already saved" : `Stock enabled for ${displayName}`)
      onCompleted(response.data.item)
      onOpenChange(false)
    } catch (requestError) {
      const duplicate = getInventoryDuplicateSignal(requestError)
      if (duplicate) {
        setDuplicateSignal(duplicate)
      } else {
        setError(getInventoryApiError(requestError, "Stock could not be set up for this menu item."))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Set up stock — {displayName}</DialogTitle>
          <DialogDescription>
            Track this menu item with its own canonical inventory record. Availability always comes from recorded stock movements.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="menu-simple-stock-unit">Unit</Label>
            <Select value={stockUnit} onValueChange={(value) => setStockUnit(value as InventoryTrackingUnit)} disabled={saving}>
              <SelectTrigger id="menu-simple-stock-unit"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SIMPLE_STOCK_UNIT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="menu-simple-stock-opening">Starting quantity</Label>
            <Input id="menu-simple-stock-opening" inputMode="numeric" value={openingQuantity} onChange={(event) => setOpeningQuantity(event.target.value)} disabled={saving || isReenablingPausedStock} />
            <p className="text-xs text-muted-foreground">{isReenablingPausedStock ? "This paused record keeps its existing balance. Adjust it after re-enabling if needed." : "This creates an opening stock movement, not an editable availability value."}</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="menu-simple-stock-threshold">Low-stock alert</Label>
            <Input id="menu-simple-stock-threshold" inputMode="numeric" value={lowStockThreshold} onChange={(event) => setLowStockThreshold(event.target.value)} disabled={saving} />
            <p className="text-xs text-muted-foreground">You can update this alert later from Manage stock.</p>
          </div>

          {duplicateSignal ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-900 dark:bg-amber-950/30">
              <div className="flex gap-2 font-medium"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />Existing stock item found</div>
              <p className="mt-2 text-muted-foreground">{selectedDuplicateLabel} already exists. Using it retains its recorded quantity and low-stock alert.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void submit({
                    inventoryItemId: duplicateSignal.candidate.inventoryItemId,
                    reactivateInventoryItem: !duplicateSignal.candidate.isActive,
                  })}
                  disabled={saving}
                >
                  {duplicateSignal.candidate.isActive ? "Use existing item" : "Reactivate and use item"}
                </Button>
                {duplicateSignal.conflictType === "category_variant" && duplicateSignal.canContinue ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => void submit({ allowCategoryVariant: true })} disabled={saving}>
                    Keep separate stock item
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            Enable Simple Stock
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
