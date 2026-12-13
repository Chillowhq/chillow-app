"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ClipboardList, Heart, Headphones, ShoppingBasket, UtensilsCrossed } from "lucide-react"
import { useParams, usePathname } from "next/navigation"
import { useCartStore } from "@/store/cart-store"
import { useGuestLanguage } from "@/components/providers/guest-language-provider"

type GuestBottomNavigationProps = {
  children: ReactNode
}

type GuestTab = "menu" | "saved" | "basket" | "orders" | "help"

// The in-app order summary remains part of the guest app so Basket stays
// available and active there. Confirmation is intentionally focused.
const HIDDEN_NAVIGATION_SEGMENTS = new Set(["confirmation"])

function currentGuestTab(pathname: string, servicePointId: string): GuestTab {
  const basePath = `/s/${servicePointId}`
  const section = pathname.slice(basePath.length).split("/").filter(Boolean)[0]

  if (section === "saved") return "saved"
  if (section === "order") return "basket"
  if (section === "orders" || section === "status") return "orders"
  if (section === "waitstaff-request") return "help"
  return "menu"
}

export default function GuestBottomNavigation({ children }: GuestBottomNavigationProps) {
  const pathname = usePathname()
  const params = useParams()
  const servicePointId = params.servicePointId as string | undefined
  const { t } = useGuestLanguage()
  const itemCount = useCartStore((state) =>
    state.items.reduce((total, item) => total + item.quantity, 0),
  )

  if (!servicePointId) return <>{children}</>

  const basePath = `/s/${servicePointId}`
  const currentSection = pathname.slice(basePath.length).split("/").filter(Boolean)[0]
  const isVisible = !HIDDEN_NAVIGATION_SEGMENTS.has(currentSection)
  const activeTab = currentGuestTab(pathname, servicePointId)

  const tabs: Array<{
    id: GuestTab
    label: string
    href: string
    icon: typeof UtensilsCrossed
  }> = [
    { id: "menu", label: t("navigation.menu"), href: `${basePath}/menu`, icon: UtensilsCrossed },
    { id: "saved", label: t("navigation.saved"), href: `${basePath}/saved`, icon: Heart },
    { id: "basket", label: t("navigation.basket"), href: `${basePath}/order`, icon: ShoppingBasket },
    { id: "orders", label: t("navigation.orders"), href: `${basePath}/orders`, icon: ClipboardList },
    { id: "help", label: t("navigation.help"), href: `${basePath}/waitstaff-request`, icon: Headphones },
  ]

  return (
    <>
      <div className={isVisible ? "pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0" : undefined}>
        {children}
      </div>

      {isVisible && (
        <nav
          aria-label="Guest navigation"
          data-testid="guest-bottom-navigation"
          className="fixed inset-x-3 z-40 mx-auto max-w-lg rounded-[1.35rem] border border-white/15 px-1 py-1 text-white shadow-[0_12px_30px_rgba(15,23,42,.28)] md:hidden"
          style={{
            backgroundColor: "var(--brand-secondary, #2B304C)",
            bottom: "max(0.5rem, env(safe-area-inset-bottom))",
          }}
        >
          <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
            {tabs.map((tab) => {
              const Icon = tab.icon
              const isActive = tab.id === activeTab
              const isBasket = tab.id === "basket"
              const label = isBasket && itemCount > 0
                ? `${tab.label}, ${t("common.items", { count: itemCount })}`
                : tab.label

              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  aria-label={label}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex min-h-[3.25rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[1rem] px-1 text-[10px] font-bold outline-none transition-[background-color,color,box-shadow] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset motion-reduce:transition-none ${
                    isActive
                      ? "text-[var(--brand-text-on-brand,white)] shadow-[0_8px_20px_rgba(0,0,0,.18)]"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                  style={isActive ? {
                    background: "linear-gradient(to bottom right, var(--brand-gradient-from, #EA601A), var(--brand-gradient-to, #ff8c42))",
                  } : undefined}
                >
                  <span className="relative">
                    <Icon
                      className="h-5 w-5"
                      aria-hidden="true"
                      fill={tab.id === "saved" && isActive ? "currentColor" : "none"}
                    />
                    {isBasket && itemCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-2 -top-1 flex min-h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-[8px] font-black text-[var(--brand-text-on-brand,white)] shadow-sm"
                        style={{
                          background: "linear-gradient(to bottom right, var(--brand-gradient-from, #EA601A), var(--brand-gradient-to, #ff8c42))",
                        }}
                      >
                        {itemCount > 9 ? "9+" : itemCount}
                      </span>
                    )}
                  </span>
                  <span className="truncate">{tab.label}</span>
                </Link>
              )
            })}
          </div>
        </nav>
      )}
    </>
  )
}
