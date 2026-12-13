"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, Search } from "lucide-react"
import apiClient from "@/lib/axios-config"
import { buildInventoryHref, resolveInventoryOperationalContext } from "@/lib/inventory"
import { hasManagementPermission, MANAGER_PERMISSIONS } from "@/lib/manager-permissions"
import { getMenuImageSrc, setFallbackMenuImage } from "@/lib/menu-image"
import { useAuthContext } from "@/contexts/AuthContext"
import { InventoryItemDrawer } from "@/components/owner/inventory/InventoryItemDrawer"
import { MenuItemStockDialog } from "@/components/owner/inventory/MenuItemStockDialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { InventoryRecipeMenuCandidate } from "@/types/inventory"

const PAGE_SIZE = 25

function MenuItemThumbnail({ imageUrl }: { imageUrl?: string | null }) {
  return <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
    <img src={getMenuImageSrc(imageUrl)} alt="" className="size-full object-cover" onError={(event) => setFallbackMenuImage(event.currentTarget)} />
  </div>
}

export default function InventoryMenuItemsPage() {
  const { user, loading: authLoading } = useAuthContext()
  const searchParams = useSearchParams()
  const context = resolveInventoryOperationalContext(user, searchParams.get("context"))
  const [items, setItems] = useState<InventoryRecipeMenuCandidate[]>([])
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const lastRefreshAt = useRef(0)
  const refreshInFlight = useRef(false)
  const [setupItem, setSetupItem] = useState<InventoryRecipeMenuCandidate | null>(null)
  const [managedStock, setManagedStock] = useState<{
    menuItem: InventoryRecipeMenuCandidate
    inventoryItemId: string
  } | null>(null)

  const canViewStock = hasManagementPermission(user, MANAGER_PERMISSIONS.INVENTORY_VIEW)
  const canManageStock = hasManagementPermission(user, MANAGER_PERMISSIONS.INVENTORY_MANAGE)
  const canReceive = hasManagementPermission(user, MANAGER_PERMISSIONS.INVENTORY_RECEIVE)
  const canWaste = hasManagementPermission(user, MANAGER_PERMISSIONS.INVENTORY_WASTE)
  const canAdjust = hasManagementPermission(user, MANAGER_PERMISSIONS.INVENTORY_ADJUST)
  const canSetUpSimpleStock = hasManagementPermission(user, MANAGER_PERMISSIONS.MENU_MANAGE) &&
    canManageStock && canAdjust
  const canViewRecipes = hasManagementPermission(user, MANAGER_PERMISSIONS.MENU_VIEW)

  const loadItems = useCallback(async (signal?: AbortSignal, silent = false) => {
    if (!user?.businessId) return
    if (!silent) {
      setLoading(true)
      setError(false)
    }
    try {
      const response = await apiClient.get<InventoryRecipeMenuCandidate[]>("/menu-items", {
        params: { businessId: user.businessId }, signal,
      })
      if (!signal?.aborted) setItems(response.data)
    } catch {
      if (!signal?.aborted && !silent) setError(true)
    } finally {
      if (!signal?.aborted && !silent) setLoading(false)
    }
  }, [user?.businessId])

  useEffect(() => {
    const controller = new AbortController()
    void loadItems(controller.signal)
    return () => controller.abort()
  }, [loadItems])

  useEffect(() => {
    if (!user?.businessId) return
    const refreshOnReturn = () => {
      if (document.visibilityState !== "visible" || refreshInFlight.current || Date.now() - lastRefreshAt.current < 5_000) return
      refreshInFlight.current = true
      lastRefreshAt.current = Date.now()
      void loadItems(undefined, true).finally(() => { refreshInFlight.current = false })
    }
    window.addEventListener("focus", refreshOnReturn)
    document.addEventListener("visibilitychange", refreshOnReturn)
    return () => {
      window.removeEventListener("focus", refreshOnReturn)
      document.removeEventListener("visibilitychange", refreshOnReturn)
    }
  }, [loadItems, user?.businessId])

  const categories = useMemo(
    () => [...new Set(items.map((item) => item.category).filter((value): value is string => Boolean(value)))].sort(),
    [items],
  )
  const visibleItems = useMemo(() => items.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase()) &&
    (category === "all" || item.category === category),
  ), [category, items, search])
  const pageCount = Math.max(1, Math.ceil(visibleItems.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = visibleItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const recipeHref = buildInventoryHref("/owner/inventory/recipes", context, Boolean(searchParams.get("context")))
  const isMenuStockTarget = Boolean(
    managedStock && managedStock.inventoryItemId === managedStock.menuItem.inventory?.inventoryItemId,
  )

  if (authLoading || loading) {
    return <Card><CardContent className="space-y-3 p-5">{[1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-12 w-full" />)}</CardContent></Card>
  }
  if (error) {
    return <Card><CardContent className="p-8 text-center"><p className="font-semibold">Menu items could not be loaded</p><Button className="mt-4" onClick={() => void loadItems()}>Try again</Button></CardContent></Card>
  }

  return (
    <>
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">Menu items</h2>
            <p className="text-sm text-muted-foreground">Review sellable stock and ingredient recipes for the items on your menu.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(220px,1fr)_220px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input className="pl-9" aria-label="Search menu items" placeholder="Search menu items" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} />
            </div>
            <select className="h-10 rounded-md border bg-background px-3 text-sm" aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }}>
              <option value="all">All categories</option>
              {categories.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
          {!visibleItems.length ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              {items.length ? "No menu items match these filters." : "No menu items yet. Add items in Menu and they will appear here."}
              {!items.length ? <div><Button asChild variant="outline" className="mt-4"><Link href="/owner/menu">Open Menu</Link></Button></div> : null}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Menu item</TableHead><TableHead>Simple Stock</TableHead><TableHead>Available</TableHead><TableHead>Low stock alert</TableHead><TableHead>Recipe</TableHead><TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((item) => {
                    const tracked = item.inventory?.mode === "simple" && item.inventory.mappingStatus === "active"
                    const available = tracked ? item.inventory?.availableQuantity : null
                    const inventoryItemId = item.inventory?.inventoryItemId || null
                    return (
                      <TableRow key={item._id || item.id || item.name}>
                        <TableCell><div className="flex min-w-48 items-center gap-3"><MenuItemThumbnail imageUrl={item.imageUrl} /><div className="min-w-0 max-w-64"><div className="break-words font-medium">{item.name}</div><div className="break-words text-xs text-muted-foreground">{item.category || "Uncategorized"}</div></div></div></TableCell>
                        <TableCell>{tracked ? "On" : "Off"}</TableCell>
                        <TableCell>{tracked ? `${available ?? 0} ${item.inventory?.unit || "units"}` : "—"}</TableCell>
                        <TableCell>{tracked ? item.inventory?.lowStockThreshold ?? item.lowStockThreshold ?? "—" : "—"}</TableCell>
                        <TableCell>{item.inventory?.ingredientTracking?.configured ? "Recipe linked" : "No recipe"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            {tracked && inventoryItemId && canViewStock ? (
                              <Button size="sm" variant="outline" onClick={() => setManagedStock({ menuItem: item, inventoryItemId })}>Manage stock</Button>
                            ) : !tracked && canSetUpSimpleStock ? (
                              <Button size="sm" variant="outline" onClick={() => setSetupItem(item)}>Set up stock</Button>
                            ) : <span className="self-center text-xs text-muted-foreground">Stock access unavailable</span>}
                            <Button asChild size="sm" variant="outline"><Link href={recipeHref}>Manage ingredients</Link></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {visibleItems.length > 0 ? (
            <nav aria-label="Menu items pagination" className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
              <p className="text-sm text-muted-foreground">Page {currentPage} of {pageCount}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1}><ChevronLeft className="size-4" aria-hidden="true" /> Previous</Button>
                <Button variant="outline" size="sm" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount}>Next <ChevronRight className="size-4" aria-hidden="true" /></Button>
              </div>
            </nav>
          ) : null}
        </CardContent>
      </Card>
      <MenuItemStockDialog
        item={setupItem}
        open={Boolean(setupItem)}
        onOpenChange={(nextOpen) => { if (!nextOpen) setSetupItem(null) }}
        onCompleted={(updatedItem) => {
          const updatedId = updatedItem._id || updatedItem.id
          setItems((currentItems) => currentItems.map((currentItem) =>
            (currentItem._id || currentItem.id) === updatedId ? updatedItem : currentItem,
          ))
          void loadItems(undefined, true)
        }}
      />
      <InventoryItemDrawer
        key={managedStock?.inventoryItemId || "closed-menu-stock-drawer"}
        open={Boolean(managedStock)}
        itemId={managedStock?.inventoryItemId || null}
        defaultCurrency={user?.currency || "EUR"}
        canManage={canManageStock}
        canReceive={canReceive}
        canWaste={canWaste}
        canAdjust={canAdjust}
        canViewRecipes={canViewRecipes}
        contextTitle={isMenuStockTarget && managedStock ? `Manage stock — ${managedStock.menuItem.name}` : undefined}
        contextDescription={isMenuStockTarget ? "Stock details, operations, and history for this menu item." : undefined}
        hideLifecycleActions={isMenuStockTarget}
        menuLinkedStockSettings={isMenuStockTarget}
        onOpenChange={(nextOpen) => { if (!nextOpen) setManagedStock(null) }}
        onItemChanged={() => { void loadItems(undefined, true) }}
        onItemDeleted={() => { setManagedStock(null); void loadItems() }}
        onViewItem={(inventoryItemId) => setManagedStock((current) => current ? { ...current, inventoryItemId } : current)}
      />
    </>
  )
}
