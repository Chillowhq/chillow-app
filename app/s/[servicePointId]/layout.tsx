"use client"

import { ReactNode } from "react"
import GuestBottomNavigation from "@/components/guest-bottom-navigation"
import MenuButton from "@/components/menu-button"
import OrderEtaWidget from "@/components/order-eta-widget"
import { CustomerGuestRealtimeProvider } from "@/components/providers/customer-guest-realtime-provider"
import { CustomerThemeProvider } from "@/components/providers/customer-theme-provider"
import { GuestLanguageProvider } from "@/components/providers/guest-language-provider"
import { GuestMenuProvider } from "@/components/providers/guest-menu-provider"

export default function TableLayout({ children }: { children: ReactNode }) {
  return (
    <CustomerThemeProvider>
      <GuestLanguageProvider>
        <GuestMenuProvider>
        <CustomerGuestRealtimeProvider>
          <GuestBottomNavigation>{children}</GuestBottomNavigation>
          <OrderEtaWidget />
          <MenuButton />
        </CustomerGuestRealtimeProvider>
        </GuestMenuProvider>
      </GuestLanguageProvider>
    </CustomerThemeProvider>
  )
}
