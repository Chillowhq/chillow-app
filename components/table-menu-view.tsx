"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ChevronRight, Clock, Flame, Heart, Search, UtensilsCrossed, X } from "lucide-react"
import type { MenuItem } from "@/app/owner/menu/page"
import CartBar from "@/components/cart-bar"
import CategoryTabs from "@/components/category-tabs"
import CustomerHeader from "@/components/customer-header"
import GuestWaitstaffRequestCard from "@/components/guest-waitstaff-request-card"
import { MenuPageSkeleton } from "@/components/customer-loading-skeletons"
import FeaturedSwiper from "@/components/featured-swiper"
import ItemDetailSheet from "@/components/item-detail-sheet"
import MenuCard from "@/components/menu-card"
import { useOptionalCustomerGuestRealtime } from "@/components/providers/customer-guest-realtime-provider"
import { useCustomerTheme } from "@/components/providers/customer-theme-provider"
import { BusinessProvider, getServicePointTerm } from "@/contexts/BusinessContext"
import { GuestMenuProvider, useGuestMenu, useOptionalGuestMenu } from "./providers/guest-menu-provider"
import { usePublicBusinessConfig } from "./providers/guest-public-config-provider"
import {
  ensureSessionId,
  getServicePointLabel,
  saveBusinessId,
  saveTableToken,
} from "@/lib/guest-session"
import { getNextOpening, isRestaurantOpen } from "@/lib/operating-hours"
import { getTableMenuUrl } from "@/lib/customer-routes"
import { useCartStore } from "@/store/cart-store"
import { useSavedMenuItems } from "@/hooks/use-saved-menu-items"
import { useGuestTranslation } from "@/components/providers/guest-language-provider"
import { getMenuItemDisplay, menuItemMatchesSearch } from "@/lib/guest-i18n/menu-content"
import MenuTranslationNotice from "@/components/menu-translation-notice"

interface TableMenuViewProps {
  businessId: string
  servicePointId: string
  sessionToken?: string
  servicePointLabel?: string | null
  servicePointQrCode?: string | null
  isWaiterMode?: boolean
  view?: "menu" | "saved"
}

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export default function TableMenuView(props: TableMenuViewProps) {
  const resource = useOptionalGuestMenu()
  if (!resource) return <GuestMenuProvider audience={props.isWaiterMode ? "staff" : "guest"}><TableMenuContent {...props} /></GuestMenuProvider>
  return <TableMenuContent {...props} />
}

function TableMenuContent({
  businessId,
  servicePointId,
  sessionToken,
  servicePointLabel,
  isWaiterMode = false,
  view = "menu",
}: TableMenuViewProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [activeCategory, setActiveCategory] = useState("all")
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [rateLimitRetryAt, setRateLimitRetryAt] = useState<number | null>(null)
  const isSavedView = view === "saved"
  const { savedItemIds, isSavedMenuItem, toggleSavedMenuItem } = useSavedMenuItems(businessId)

  const cartItems = useCartStore((state) => state.items)
  const ensureCartContext = useCartStore((state) => state.ensureContext)
  const { useBranding, branding } = useCustomerTheme()
  const { t, language } = useGuestTranslation()
  const guestRealtime = useOptionalCustomerGuestRealtime()
  if (!isWaiterMode && !guestRealtime) {
    throw new Error("Guest menu must be used within CustomerGuestRealtimeProvider")
  }
  const refreshGuestVisit = guestRealtime?.refreshGuestVisit
  const { data: restaurant, load: loadConfig } = usePublicBusinessConfig()
  const { items: canonicalItems, popular, load: loadMenu, loadPopular } = useGuestMenu()
  const isQrOrderingDisabled = restaurant?.orderingPreferences?.qrOrderingEnabled === false
  const hideOutOfStock = restaurant?.orderingPreferences?.hideOutOfStockItems ?? false
  const menuItems = useMemo(() => hideOutOfStock ? canonicalItems.filter(item => item.isAvailable) : canonicalItems, [canonicalItems, hideOutOfStock])
  const popularItems = useMemo(() => hideOutOfStock ? popular.filter(item => item.isAvailable) : popular, [popular, hideOutOfStock])
  const categories = useMemo(() => {
    const discovered = [...new Set(menuItems.map(item => item.category).filter(Boolean))]
    const configured = (restaurant?.menuCategories || []).filter((category: string) => discovered.includes(category))
    return ["all", ...configured, ...discovered.filter(category => !configured.includes(category))]
  }, [menuItems, restaurant?.menuCategories])

  const fetchData = useCallback(async (allowRateLimitRetry = true) => {
    setIsLoading(true)
    setLoadError(false)
    setRateLimitRetryAt(null)

    try {
      const config = await loadConfig()
      if (config?.orderingPreferences?.qrOrderingEnabled === false) return
      await loadMenu()
      if (!isSavedView) await loadPopular().catch(() => {})
    } catch (error) {
      const response = (error as { response?: { status?: number; headers?: Record<string, unknown> } } | null)?.response
      if (response?.status === 429 && allowRateLimitRetry) {
        const retryAfter = response.headers?.["retry-after"]
        const seconds = Number(retryAfter)
        const delay = typeof retryAfter === "string" && !Number.isFinite(seconds)
          ? Date.parse(retryAfter) - Date.now()
          : seconds * 1000
        // One retry, after the server's window. Never spin or bypass admission limits.
        setRateLimitRetryAt(Date.now() + Math.min(60000, Math.max(1000, Number.isFinite(delay) && delay > 0 ? delay : 60000)) + 250)
        return
      }
      console.error("[fetchMenuData]", error)
      setLoadError(true)
    } finally {
      setIsLoading(false)
    }
  }, [loadConfig, loadMenu, loadPopular, isSavedView])

  useEffect(() => {
    if (rateLimitRetryAt === null) return
    const timer = setTimeout(() => void fetchData(false), Math.max(0, rateLimitRetryAt - Date.now()))
    return () => clearTimeout(timer)
  }, [fetchData, rateLimitRetryAt])

  useEffect(() => {
    ensureCartContext({
      actor: isWaiterMode ? "waitstaff" : "customer",
      businessId,
      servicePointId,
    })
    if (!isWaiterMode && businessId) {
      saveBusinessId(businessId)
      refreshGuestVisit?.()
    }
    void fetchData()
  }, [
    businessId,
    ensureCartContext,
    fetchData,
    isWaiterMode,
    refreshGuestVisit,
    servicePointId,
  ])

  useEffect(() => {
    if (isWaiterMode) return
    ensureSessionId()
    if (sessionToken) {
      saveTableToken(servicePointId, sessionToken)
      refreshGuestVisit?.()
    }
  }, [isWaiterMode, refreshGuestVisit, servicePointId, sessionToken])

  const categoryLabels = Object.fromEntries(menuItems.map(item => {
    const display = getMenuItemDisplay(item, language)
    return [item.category, { text: display.category, lang: display.categoryLang }]
  }))
  const normalizedSearch = searchQuery.trim().toLowerCase()
  const filteredItems = useMemo(
    () =>
      menuItems.filter((item) => {
        const matchesSearch =
          menuItemMatchesSearch(item, normalizedSearch, language)
        const matchesCategory =
          activeCategory === "all" || item.category === activeCategory
        return matchesSearch && matchesCategory
      }),
    [activeCategory, language, menuItems, normalizedSearch],
  )

  const itemsByCategory = useMemo(() => {
    const groups: Record<string, MenuItem[]> = {}
    for (const item of menuItems) {
      if (!groups[item.category]) groups[item.category] = []
      groups[item.category].push(item)
    }
    return groups
  }, [menuItems])
  const savedItems = useMemo(
    () => menuItems.filter((item) => Boolean(item.id) && savedItemIds.includes(item.id!)),
    [menuItems, savedItemIds],
  )

  const itemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  )
  const isOpen = restaurant
    ? isRestaurantOpen(restaurant.operatingHours, restaurant.timezone)
    : true
  const callWaiterEnabled =
    restaurant?.orderingPreferences?.callWaiterEnabled ??
    restaurant?.settings?.callWaiterEnabled ??
    true
  const servicePointTerm = getServicePointTerm(restaurant?.capabilities)
  const displayServicePoint =
    servicePointLabel || getServicePointLabel() || servicePointTerm.singular
  const showDiscovery = activeCategory === "all" && !normalizedSearch

  const openItem = (item: MenuItem) => {
    setSelectedItem(item)
    setIsDetailOpen(true)
  }

  if (isLoading) return <MenuPageSkeleton />

  if (loadError || rateLimitRetryAt !== null) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 py-16">
        <div role={rateLimitRetryAt !== null ? "status" : "alert"} className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-lg">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary">
            <UtensilsCrossed className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-black text-foreground">{rateLimitRetryAt !== null ? t("menuLoad.rateLimitedTitle") : t("menu.menuLoadError")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {rateLimitRetryAt !== null ? t("menuLoad.rateLimitedDescription") : t("menu.menuLoadErrorDescription")}
          </p>
          <button
            type="button"
            onClick={() => void fetchData()}
            disabled={rateLimitRetryAt !== null}
            className="mt-6 min-h-11 rounded-full bg-[var(--brand-primary,#EA601A)] px-6 font-bold text-[var(--brand-text-on-brand,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#EA601A)] focus-visible:ring-offset-2"
          >
            {t("common.retry")}
          </button>
        </div>
      </main>
    )
  }

  return (
    <BusinessProvider
      businessType={restaurant?.businessType}
      modules={restaurant?.modules}
      capabilities={restaurant?.capabilities}
    >
      <main
        className={`min-h-screen overflow-x-hidden ${itemCount > 0 ? "pb-36" : "pb-24"}`}
        style={{ backgroundColor: "var(--brand-background, hsl(var(--background)))" }}
      >
        {!isSavedView && !isQrOrderingDisabled && (
          <FeaturedSwiper
            items={menuItems}
            currency={restaurant?.currency}
            onItemClick={openItem}
          />
        )}

        <div
          className={`relative z-20 bg-background ${
            isQrOrderingDisabled || isSavedView
              ? "pt-[max(1rem,env(safe-area-inset-top))]"
              : "-mt-8 rounded-t-[2.75rem] pt-1 shadow-[0_-18px_42px_-30px_rgba(15,23,42,.5)]"
          }`}
        >
          <CustomerHeader
            useBranding={useBranding}
            branding={branding || {}}
            businessName={restaurant?.displayName || restaurant?.name || ""}
            businessLogoUrl={restaurant?.logoUrl}
            displayServicePoint={displayServicePoint}
            isOpen={isOpen}
          />
          {menuItems.some(item => getMenuItemDisplay(item, language).translated) && (
            <div className="mx-auto max-w-5xl px-4 sm:px-6"><MenuTranslationNotice /></div>
          )}

          {!isSavedView && !isWaiterMode && callWaiterEnabled && isOpen && (
            <GuestWaitstaffRequestCard
              servicePointId={servicePointId}
              servicePointLabel={displayServicePoint}
            />
          )}

          {!isOpen && (
            <div
              className="mx-auto -mt-3 max-w-5xl pb-5"
              style={{
                paddingLeft: "max(1rem, env(safe-area-inset-left))",
                paddingRight: "max(1rem, env(safe-area-inset-right))",
              }}
            >
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/50">
                    <Clock className="h-5 w-5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-amber-900 dark:text-amber-200">{t("menu.currentlyClosed")}</p>
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      {getNextOpening(restaurant?.operatingHours, restaurant?.timezone)}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-amber-200 px-2.5 py-1 text-[10px] font-black uppercase text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                  {t("menu.viewingOnly")}
                </span>
              </div>
            </div>
          )}

          {!isSavedView && !isQrOrderingDisabled && (
            <div
              className="mx-auto max-w-5xl pb-5"
              style={{
                paddingLeft: "max(1rem, env(safe-area-inset-left))",
                paddingRight: "max(1rem, env(safe-area-inset-right))",
              }}
            >
              <label htmlFor="guest-menu-search" className="sr-only">
                {t("menu.searchLabel")}
              </label>
              <div className="relative mx-auto max-w-4xl">
                <Search className="pointer-events-none absolute left-5 top-1/2 h-6 w-6 -translate-y-1/2 text-foreground/75" strokeWidth={2.25} aria-hidden="true" />
                <input
                  id="guest-menu-search"
                  type="search"
                  placeholder={t("menu.searchPlaceholder")}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="min-h-16 w-full rounded-full border border-border bg-card pl-14 pr-14 text-base font-semibold text-foreground shadow-[0_14px_38px_-22px_rgba(15,23,42,.55)] outline-none transition placeholder:font-medium placeholder:text-muted-foreground focus:border-[var(--brand-primary,#EA601A)] focus:ring-4 focus:ring-[var(--brand-ring,rgba(234,96,26,.15))] motion-reduce:transition-none sm:text-lg"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label={t("menu.clearSearch")}
                    className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#EA601A)] motion-reduce:transition-none"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {isSavedView ? (
          <section
            className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12"
            aria-labelledby="saved-meals-heading"
            data-testid="saved-meals-view"
          >
            <div className="mb-6 flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand-muted,hsl(var(--secondary)))] text-[var(--brand-primary,#EA601A)]">
                <Heart className="h-5 w-5" fill="currentColor" aria-hidden="true" />
              </span>
              <div>
                <h1 id="saved-meals-heading" className="text-2xl font-black text-foreground sm:text-3xl">
                  {t("saved.title")}
                </h1>
                <p className="mt-1 text-sm font-medium text-muted-foreground">
                  {t("saved.description")}
                </p>
              </div>
            </div>

            {savedItems.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                {savedItems.map((item) => (
                  <MenuCard
                    key={item.id}
                    item={item}
                    currency={restaurant?.currency}
                    onClick={() => openItem(item)}
                    isBusinessOpen={isOpen}
                    isSaved={isSavedMenuItem(item.id)}
                    onToggleSaved={() => toggleSavedMenuItem(item.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-[2rem] border border-border bg-card px-6 py-14 text-center shadow-sm">
                <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-secondary">
                  <Heart className="h-9 w-9 text-muted-foreground" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-black text-foreground">{t("saved.emptyTitle")}</h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                  {t("saved.emptyDescription")}
                </p>
                <Link
                  href={getTableMenuUrl(servicePointId, businessId)}
                  className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--brand-primary,#EA601A)] px-5 text-sm font-bold text-[var(--brand-text-on-brand,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#EA601A)] focus-visible:ring-offset-2"
                >
                  {t("common.browseMenu")}
                </Link>
              </div>
            )}
          </section>
        ) : isQrOrderingDisabled ? (
          <section className="mx-auto flex w-full max-w-3xl flex-col items-center justify-center px-4 py-12 text-center sm:py-20">
            <div className="w-full rounded-[2rem] border border-border bg-card p-8 shadow-lg sm:p-14">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-secondary">
                <UtensilsCrossed className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
                {t("menu.qrOrderingDisabled")}
              </h2>
              <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
                {t("menu.qrOrderingDisabledDescription")}
              </p>
            </div>
          </section>
        ) : (
          <>
            <nav
              aria-label={t("menu.categories")}
              className="sticky z-30 border-b border-border/60 bg-background/95 shadow-[0_10px_32px_-28px_rgba(15,23,42,.65)] backdrop-blur-xl"
              style={{ top: "env(safe-area-inset-top)" }}
            >
              <div
                className="mx-auto max-w-5xl"
                style={{
                  paddingLeft: "max(1rem, env(safe-area-inset-left))",
                  paddingRight: "max(1rem, env(safe-area-inset-right))",
                }}
              >
                <CategoryTabs
                  categoryLabels={categoryLabels}
                  categories={categories}
                  activeCategory={activeCategory}
                  onCategoryChange={setActiveCategory}
                />
              </div>
            </nav>

            <div
              className="mx-auto max-w-5xl py-8 sm:py-12"
              style={{
                paddingLeft: "max(1rem, env(safe-area-inset-left))",
                paddingRight: "max(1rem, env(safe-area-inset-right))",
              }}
            >
              {menuItems.length === 0 ? (
                <section className="py-16 text-center" aria-labelledby="empty-menu-title">
                  <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-secondary">
                    <UtensilsCrossed className="h-9 w-9 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <h2 id="empty-menu-title" className="text-2xl font-black text-foreground">{t("menu.noItems")}</h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                    {t("menu.noItemsDescription")}
                  </p>
                </section>
              ) : showDiscovery ? (
                <div className="space-y-12">
                  {popularItems.length > 0 && (
                    <section aria-labelledby="popular-menu-heading">
                      <div className="mb-5 flex items-end justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--brand-text-on-brand,white)] shadow-md"
                            style={{
                              background:
                                "linear-gradient(to bottom right, var(--brand-gradient-from, #f97316), var(--brand-gradient-to, #ef4444))",
                            }}
                          >
                            <Flame className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <div>
                            <h2 id="popular-menu-heading" className="text-xl font-black leading-tight text-foreground sm:text-2xl">
                              {t("menu.popularTitle")}
                            </h2>
                            <p className="mt-0.5 text-xs font-medium text-muted-foreground sm:text-sm">{t("menu.popularDescription")}</p>
                          </div>
                        </div>
                      </div>
                      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {popularItems.slice(0, 8).map((item) => (
                          <div key={`popular-${item.id}`} className="w-[54vw] min-w-[172px] max-w-[232px] shrink-0 snap-start">
                            <MenuCard
                              item={item}
                              currency={restaurant?.currency}
                              onClick={() => openItem(item)}
                              showCategory
                              isBusinessOpen={isOpen}
                              isSaved={isSavedMenuItem(item.id)}
                              onToggleSaved={isWaiterMode ? undefined : () => toggleSavedMenuItem(item.id)}
                            />
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {categories
                    .filter((category) => category !== "all")
                    .map((category) => {
                      const categoryItems = itemsByCategory[category]
                      if (!categoryItems?.length) return null

                      return (
                        <section key={category} aria-labelledby={`category-${category}`}>
                          <div className="mb-5 flex items-center justify-between gap-4">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand-muted,hsl(var(--secondary)))] text-[var(--brand-primary,#EA601A)]">
                                <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <h2 id={`category-${category}`} className="truncate text-xl font-black text-foreground sm:text-2xl">
                                  <span lang={categoryLabels[category]?.lang}>{categoryLabels[category]?.text || titleCase(category)}</span>
                                </h2>
                              </div>
                            </div>
                            {categoryItems.length > 4 && (
                              <button
                                type="button"
                                onClick={() => setActiveCategory(category)}
                                className="flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-bold text-[var(--brand-primary,#EA601A)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#EA601A)]"
                                aria-label={t("menu.itemCount", { count: categoryItems.length })}
                              >
                                {t("common.viewAll")}
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            {categoryItems.slice(0, 4).map((item) => (
                              <div key={`preview-${item.id}`} className="w-[54vw] min-w-[172px] max-w-[232px] shrink-0 snap-start md:w-auto md:min-w-0 md:max-w-none">
                                <MenuCard
                                  item={item}
                                  currency={restaurant?.currency}
                                  onClick={() => openItem(item)}
                                  isBusinessOpen={isOpen}
                                  isSaved={isSavedMenuItem(item.id)}
                                  onToggleSaved={isWaiterMode ? undefined : () => toggleSavedMenuItem(item.id)}
                                />
                              </div>
                            ))}
                          </div>
                        </section>
                      )
                    })}
                </div>
              ) : filteredItems.length > 0 ? (
                <section aria-labelledby="filtered-menu-heading">
                  <div className="mb-6 flex items-end justify-between gap-4">
                    <div>
                      <h2 id="filtered-menu-heading" className="text-2xl font-black text-foreground sm:text-3xl">
                        {normalizedSearch ? t("menu.searchResults") : titleCase(activeCategory)}
                      </h2>
                      <p className="mt-1 text-sm font-medium text-muted-foreground">
                        {normalizedSearch
                          ? t("menu.matchingResults", { count: filteredItems.length, query: searchQuery.trim() })
                          : t("menu.itemCount", { count: filteredItems.length })}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                    {filteredItems.map((item) => (
                      <MenuCard
                        key={item.id}
                        item={item}
                        currency={restaurant?.currency}
                        onClick={() => openItem(item)}
                        showCategory={Boolean(normalizedSearch)}
                        isBusinessOpen={isOpen}
                        isSaved={isSavedMenuItem(item.id)}
                        onToggleSaved={isWaiterMode ? undefined : () => toggleSavedMenuItem(item.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : (
                <section className="py-16 text-center" aria-labelledby="no-results-title">
                  <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-secondary">
                    <Search className="h-9 w-9 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <h2 id="no-results-title" className="text-2xl font-black text-foreground">
                    {normalizedSearch ? t("menu.noMatchingItems") : t("menu.noCategoryAvailable", { category: activeCategory })}
                  </h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                    {normalizedSearch
                      ? t("menu.searchGuidance")
                      : t("menu.categoryGuidance")}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("")
                      setActiveCategory("all")
                    }}
                    className="mt-6 min-h-11 rounded-full border border-border bg-background px-5 font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#EA601A)]"
                  >
                    {normalizedSearch ? t("menu.clearSearchAction") : t("menu.browseAll")}
                  </button>
                </section>
              )}
            </div>
          </>
        )}

        {(!useBranding || !branding?.removeQuickServeBranding) && (
          <footer className="mx-auto mt-8 max-w-5xl border-t border-border py-8 text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
            Powered by Chillow
          </footer>
        )}

        {itemCount > 0 && (
          <CartBar
            itemCount={itemCount}
            subtotal={subtotal}
            servicePointId={servicePointId}
            currency={restaurant?.currency}
            isOpen={isOpen}
            isWaiterMode={isWaiterMode}
          />
        )}

        <ItemDetailSheet
          item={menuItems.find(item => item.id === selectedItem?.id) || selectedItem}
          isOpen={isDetailOpen}
          onClose={() => setIsDetailOpen(false)}
          currency={restaurant?.currency}
          isBusinessOpen={isOpen}
        />
      </main>
    </BusinessProvider>
  )
}
