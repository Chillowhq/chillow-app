"use client"

import { useEffect, useMemo, useState } from "react"
import { Loader2, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import apiClient from "@/lib/axios-config"
import {
  getInventoryApiError,
  getInventoryDomainsForBusiness,
  getInventoryDuplicateSignal,
  formatInventoryQuantity,
  getInventoryUnitLabel,
  INVENTORY_TRACKING_UNIT_OPTIONS,
  inventoryCostToInput,
  inventoryCostToMinor,
} from "@/lib/inventory"
import { useAuthContext } from "@/contexts/AuthContext"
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
import { Switch } from "@/components/ui/switch"
import type {
  InventoryDuplicateSignal,
  InventoryDomain,
  InventoryItem,
  InventoryTrackingUnit,
} from "@/types/inventory"

type InventoryItemFormDialogProps = {
  open: boolean
  mode: "create" | "edit"
  item?: InventoryItem | null
  defaultCurrency: string
  trackingUnitLocked?: boolean
  domainOptions?: Array<{ value: InventoryDomain; label: string }>
  onOpenChange: (open: boolean) => void
  onSaved: (item: InventoryItem) => void
  onViewExisting?: (inventoryItemId: string) => void
  onReceiveFirstDelivery?: (item: InventoryItem) => void
}

function getCurrencyDisplay(currency: string) {
  if (!currency) return "¤"
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).formatToParts(0).find((part) => part.type === "currency")?.value || currency
  } catch {
    return currency
  }
}

export function InventoryItemFormDialog({
  open,
  mode,
  item,
  defaultCurrency,
  trackingUnitLocked = false,
  domainOptions: allowedDomainOptions,
  onOpenChange,
  onSaved,
  onViewExisting,
}: InventoryItemFormDialogProps) {
  const { user } = useAuthContext()
  const businessDomainOptions = useMemo(() => getInventoryDomainsForBusiness(user), [user])
  const domainOptions = allowedDomainOptions ?? businessDomainOptions
  const [name, setName] = useState("")
  const [domain, setDomain] = useState<InventoryDomain>("food_service")
  const [category, setCategory] = useState("")
  const [trackingUnit, setTrackingUnit] = useState<InventoryTrackingUnit>("piece")
  const [lowStockThreshold, setLowStockThreshold] = useState("0")
  const [startingQuantity, setStartingQuantity] = useState("0")
  const [unitCost, setUnitCost] = useState("")
  const [costCurrency, setCostCurrency] = useState(defaultCurrency || "EUR")
  const [isActive, setIsActive] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [duplicateSignal, setDuplicateSignal] = useState<InventoryDuplicateSignal | null>(null)
  const [createdItem, setCreatedItem] = useState<InventoryItem | null>(null)
  const [creationKey, setCreationKey] = useState("")
  const [categories, setCategories] = useState<string[]>([])
  const [addingCategory, setAddingCategory] = useState(false)
  const [newCategory, setNewCategory] = useState("")
  const [categoryError, setCategoryError] = useState<string | null>(null)
  const currencyDisplay = useMemo(() => getCurrencyDisplay(costCurrency), [costCurrency])

  useEffect(() => {
    if (!open) return
    const currency = item?.costCurrency || defaultCurrency || ""
    setName(item?.name || "")
    setDomain(item?.domain || domainOptions[0]?.value || "food_service")
    setCategory(item?.category || "")
    setTrackingUnit(item?.trackingUnit || "piece")
    setLowStockThreshold(String(item?.lowStockThreshold ?? 0))
    setStartingQuantity("0")
    setUnitCost(inventoryCostToInput(item?.unitCostMinor ?? null, currency))
    setCostCurrency(currency)
    setIsActive(item?.isActive ?? true)
    setError(null)
    setDuplicateSignal(null)
    setCreatedItem(null)
    setAddingCategory(false)
    setNewCategory("")
    setCategoryError(null)
    setCreationKey(mode === "create" ? crypto.randomUUID() : "")
  }, [defaultCurrency, domainOptions, item, mode, open])

  useEffect(() => {
    if (!open) return
    let active = true
    apiClient.get<{ categories: Array<{ name: string }> }>("/owner/inventory/categories")
      .then((response) => { if (active) setCategories([...new Set([...response.data.categories.map((entry) => entry.name), ...(item?.category ? [item.category] : [])])].sort((a, b) => a.localeCompare(b))) })
      .catch(() => { if (active) setCategoryError("Stock categories could not be loaded") })
    return () => { active = false }
  }, [item?.category, open])

  const addCategory = async () => {
    const name = newCategory.trim().replace(/\s+/g, " ")
    if (!name) { setCategoryError("Enter a category name"); return }
    setCategoryError(null)
    try {
      await apiClient.post("/owner/inventory/categories", { name })
      setCategories((current) => [...current.filter((entry) => entry.toLowerCase() !== name.toLowerCase()), name].sort((a, b) => a.localeCompare(b)))
      setCategory(name)
      setNewCategory("")
      setAddingCategory(false)
    } catch (requestError) {
      setCategoryError(getInventoryApiError(requestError, "Category could not be added"))
    }
  }

  const removeCategory = async () => {
    if (!category) return
    const confirmed = window.confirm("Remove this category? Items in this category will become Uncategorized. Their stock quantities and recipes won't change.")
    if (!confirmed) return
    try {
      await apiClient.delete(`/owner/inventory/categories/${encodeURIComponent(category)}`)
      setCategories((current) => current.filter((entry) => entry !== category))
      setCategory("")
    } catch (requestError) {
      setCategoryError(getInventoryApiError(requestError, "Category could not be removed"))
    }
  }

  const save = async (allowCategoryVariant = false) => {
    setError(null)
    setDuplicateSignal(null)

    if (!name.trim()) {
      setError("Item name is required")
      return
    }
    if (!/^\d+$/.test(lowStockThreshold.trim())) {
      setError("Low-stock threshold must be a whole number in the item's tracking unit")
      return
    }
    if (mode === "create" && (!/^\d+$/.test(startingQuantity.trim()) || !Number.isSafeInteger(Number(startingQuantity)))) {
      setError("Starting quantity must be a non-negative whole number")
      return
    }

    let unitCostMinor: number | null
    try {
      unitCostMinor = inventoryCostToMinor(unitCost, costCurrency)
    } catch (costError) {
      setError(costError instanceof Error ? costError.message : "Enter a valid unit cost")
      return
    }
    if (unitCostMinor !== null && !costCurrency.trim()) {
      setError("Set your business currency before adding an item cost")
      return
    }

    const payload = {
      name: name.trim(),
      domain,
      category: category.trim() || null,
      trackingUnit,
      lowStockThreshold: Number(lowStockThreshold),
      unitCostMinor,
      costCurrency: unitCostMinor === null ? null : costCurrency.trim().toUpperCase(),
      isActive: mode === "create" ? true : isActive,
      ...(mode === "create" ? { startingQuantity: Number(startingQuantity) } : {}),
      allowCategoryVariant,
    }

    setSaving(true)
    try {
      const response = mode === "create"
        ? await apiClient.post<{ item: InventoryItem }>("/owner/inventory/items", payload, { headers: { "Idempotency-Key": creationKey } })
        : await apiClient.patch<{ item: InventoryItem }>(
            `/owner/inventory/items/${encodeURIComponent(item?.inventoryItemId || "")}`,
            payload,
          )
      const savedItem = response.data.item
      toast.success(mode === "create" ? "Inventory item created" : "Inventory item updated")
      onSaved(savedItem)
      if (mode === "create") {
        setCreatedItem(savedItem)
        return
      }
      onOpenChange(false)
    } catch (requestError) {
      const signal = getInventoryDuplicateSignal(requestError)
      if (signal) {
        setDuplicateSignal(signal)
      } else {
        setError(getInventoryApiError(
          requestError,
          mode === "create" ? "Inventory item could not be created" : "Inventory item could not be updated",
        ))
      }
    } finally {
      setSaving(false)
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    void save(false)
  }

  const viewExisting = () => {
    if (!duplicateSignal) return
    onOpenChange(false)
    onViewExisting?.(duplicateSignal.candidate.inventoryItemId)
  }

  const reactivateExisting = async () => {
    if (!duplicateSignal) return
    setSaving(true)
    setError(null)
    try {
      const response = await apiClient.patch<{ item: InventoryItem }>(
        `/owner/inventory/items/${encodeURIComponent(duplicateSignal.candidate.inventoryItemId)}`,
        { isActive: true },
      )
      toast.success("Inventory item reactivated")
      onSaved(response.data.item)
      onOpenChange(false)
      onViewExisting?.(duplicateSignal.candidate.inventoryItemId)
    } catch (requestError) {
      setError(getInventoryApiError(requestError, "Inventory item could not be reactivated"))
    } finally {
      setSaving(false)
    }
  }

  if (mode === "create" && createdItem) {
    return (
      <Dialog open={open} onOpenChange={(nextOpen) => !saving && onOpenChange(nextOpen)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Stock item added</DialogTitle>
            <DialogDescription>
              {createdItem.availableQuantity > 0
                ? `${createdItem.name} has been added to your inventory with ${formatInventoryQuantity(createdItem.availableQuantity, createdItem.trackingUnit)} available.`
                : `${createdItem.name} has been added to your inventory. You can add stock whenever you're ready.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onOpenChange(false)
                onViewExisting?.(createdItem.inventoryItemId)
              }}
            >
              View item
            </Button>
            <Button type="button" onClick={() => onOpenChange(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !saving && onOpenChange(nextOpen)}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden p-4 sm:max-w-2xl sm:p-6">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="shrink-0 pb-4 pr-8 text-left">
            <DialogTitle>{mode === "create" ? "Add stock item" : "Edit item details"}</DialogTitle>
            <DialogDescription>
              {mode === "create"
                ? "Add an ingredient or supply and enter the quantity you have available."
                : "Update descriptive details without directly changing stock balances."}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain py-1 pr-1">
            {error ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                {error}
              </div>
            ) : null}

            {duplicateSignal ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="alert">
                <p className="font-semibold">
                  {duplicateSignal.conflictType === "strong"
                    ? duplicateSignal.candidate.isActive
                      ? `An inventory item named ${duplicateSignal.candidate.name} already exists and is tracked in ${getInventoryUnitLabel(duplicateSignal.candidate.trackingUnit)}.`
                      : "An inactive inventory item with this name already exists."
                    : `Another ${duplicateSignal.candidate.name} item tracked in ${getInventoryUnitLabel(duplicateSignal.candidate.trackingUnit)} already exists under ${duplicateSignal.candidate.category || "Uncategorised"}.`}
                </p>
                <p className="mt-1 text-xs text-amber-900/80">
                  Available balance: {duplicateSignal.candidate.availableQuantity} {getInventoryUnitLabel(duplicateSignal.candidate.trackingUnit)}.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={viewExisting} disabled={saving}>
                    View existing item
                  </Button>
                  {duplicateSignal.conflictType === "strong" && !duplicateSignal.candidate.isActive ? (
                    <Button type="button" size="sm" onClick={() => void reactivateExisting()} disabled={saving}>
                      Reactivate existing item
                    </Button>
                  ) : null}
                  {duplicateSignal.conflictType === "category_variant" ? (
                    <Button type="button" size="sm" onClick={() => void save(true)} disabled={saving}>
                      Continue with this category
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="space-y-5">
              <div className="space-y-2">
              <Label htmlFor="inventory-item-name">Item name</Label>
              <Input
                id="inventory-item-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setDuplicateSignal(null)
                }}
                maxLength={120}
                placeholder="e.g. Tomatoes"
                disabled={saving}
                autoFocus
              />
              </div>

              {domainOptions.length > 1 ? (
                <div className="space-y-2">
                  <Label>Domain</Label>
                  <Select
                    value={domain}
                    onValueChange={(value: InventoryDomain) => {
                      setDomain(value)
                      setDuplicateSignal(null)
                    }}
                    disabled={saving}
                  >
                    <SelectTrigger aria-label="Inventory domain"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {domainOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <Label htmlFor="inventory-item-category">Category (optional)</Label>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button type="button" variant="ghost" size="sm" className="min-h-9" onClick={() => setAddingCategory((value) => !value)}>
                      <Plus className="size-3" aria-hidden="true" />Add New
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="min-h-9" disabled={!category} onClick={() => void removeCategory()}>
                      <Trash2 className="size-3" aria-hidden="true" />Remove
                    </Button>
                  </div>
                </div>
                <Select value={category || "uncategorized"} onValueChange={(value) => { setCategory(value === "uncategorized" ? "" : value); setDuplicateSignal(null) }} disabled={saving}>
                  <SelectTrigger id="inventory-item-category" className="w-full min-w-0"><SelectValue placeholder="Uncategorized" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="uncategorized">Uncategorized</SelectItem>
                    {categories.map((entry) => <SelectItem key={entry} value={entry}>{entry}</SelectItem>)}
                  </SelectContent>
                </Select>
                {addingCategory ? (
                  <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                    <Input className="min-w-0 flex-1" value={newCategory} onChange={(event) => setNewCategory(event.target.value)} maxLength={80} placeholder="New category" aria-label="New category name" />
                    <Button type="button" className="min-h-9" onClick={() => void addCategory()} disabled={saving}>Save</Button>
                  </div>
                ) : null}
                {categoryError ? <p role="alert" className="text-xs text-destructive">{categoryError}</p> : null}
              </div>
            </div>

            <div className="grid min-w-0 gap-x-4 gap-y-5 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
              <Label htmlFor="inventory-tracking-unit">Measured in</Label>
              <Select
                value={trackingUnit}
                onValueChange={(value: InventoryTrackingUnit) => {
                  setTrackingUnit(value)
                  setDuplicateSignal(null)
                }}
                disabled={saving || (mode === "edit" && trackingUnitLocked)}
              >
                <SelectTrigger id="inventory-tracking-unit" aria-label="Measured in">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INVENTORY_TRACKING_UNIT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
                {mode === "edit" && trackingUnitLocked ? (
                  <p className="text-xs text-muted-foreground">Locked because this item has stock or movement history.</p>
                ) : null}
              </div>

              {mode === "create" ? (
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="inventory-starting-quantity">Starting quantity</Label>
                  <Input id="inventory-starting-quantity" type="number" min="0" step="1" value={startingQuantity} onChange={(event) => setStartingQuantity(event.target.value)} disabled={saving} />
                  <p className="text-xs text-muted-foreground">Current amount on hand, in {getInventoryUnitLabel(trackingUnit).toLowerCase()}.</p>
                </div>
              ) : null}

              <div className="min-w-0 space-y-2">
              <Label htmlFor="inventory-low-threshold">Low stock alert</Label>
              <Input
                id="inventory-low-threshold"
                type="number"
                min="0"
                step="1"
                value={lowStockThreshold}
                onChange={(event) => setLowStockThreshold(event.target.value)}
                disabled={saving}
              />
                <p className="text-xs text-muted-foreground">Alert when below {getInventoryUnitLabel(trackingUnit).toLowerCase()}.</p>
              </div>

              <div className="min-w-0 space-y-2">
              <Label htmlFor="inventory-unit-cost">Cost per {getInventoryUnitLabel(trackingUnit).toLowerCase()} (optional)</Label>
              <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">{currencyDisplay}</span>
              <Input
                id="inventory-unit-cost"
                type="text"
                inputMode="decimal"
                value={unitCost}
                onChange={(event) => setUnitCost(event.target.value)}
                placeholder="0.00"
                aria-label={`Cost per ${getInventoryUnitLabel(trackingUnit).toLowerCase()} in ${costCurrency || "business currency"}`}
                className="pl-14"
                disabled={saving}
              />
              </div>
              </div>
            </div>

            {mode === "edit" ? <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
              <div>
                <Label htmlFor="inventory-item-active">Active item</Label>
                <p className="mt-1 text-xs text-muted-foreground">Inactive items cannot receive or lose stock.</p>
              </div>
              <Switch
                id="inventory-item-active"
                checked={isActive}
                onCheckedChange={setIsActive}
                disabled={saving}
              />
            </div> : null}
          </div>

          <DialogFooter className="mt-4 shrink-0 border-t pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {mode === "create" ? "Add item" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
