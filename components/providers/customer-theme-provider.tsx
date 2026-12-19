"use client"

import React, { ReactNode, useMemo } from "react"
import { usePathname } from "next/navigation"
import { GuestPublicConfigProvider, usePublicBusinessConfig } from "./guest-public-config-provider"
import { CustomerRouteSkeleton } from "@/components/customer-loading-skeletons"
import { resolveGuestBrandForeground } from "@/lib/guest-branding-colors"
import { GuestThemeScope } from "./guest-theme-scope"

export const CustomerThemeContext = React.createContext<{
  branding: any
  useBranding: boolean
  themeVars: React.CSSProperties
}>({ branding: null, useBranding: false, themeVars: {} })

export function useCustomerTheme() {
  return React.useContext(CustomerThemeContext)
}

interface CustomerThemeProviderProps {
  children: ReactNode
  businessId?: string
}

export function CustomerThemeProvider({ children, businessId: propBusinessId }: CustomerThemeProviderProps) {
  return <GuestPublicConfigProvider businessId={propBusinessId}><CustomerTheme>{children}</CustomerTheme></GuestPublicConfigProvider>
}

function CustomerTheme({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { data, loading: isLoading } = usePublicBusinessConfig()
  const useBranding = Boolean(data?.brandingAccess?.canUseBranding && data?.branding?.enabled)
  const branding = useBranding ? data.branding : null
  // Appearance is an independent structural preference. Do not discard it
  // when custom merchant colours are disabled.
  const guestAppearance = data?.branding?.guestAppearance === "dark" ? "dark" : "light"

  // Compute CSS Variables
  const themeVars = useMemo(() => {
    if (!useBranding || !branding) return {}
    
    const primary = branding.primaryColor || '#EA601A'
    const brandForeground = resolveGuestBrandForeground(primary)

    return {
      '--primary': primary,
      '--primary-foreground': brandForeground,
      '--brand-primary': primary,
      '--brand-secondary': branding.secondaryColor || '#2B304C',
      '--brand-accent': branding.accentColor || '#FB923C',
      '--brand-gradient-from': branding.primaryColor || '#EA601A',
      '--brand-gradient-to': branding.accentColor || '#ff8c42',
      '--brand-text-on-brand': brandForeground,
      '--brand-text': brandForeground, // Backwards-compatible alias
      '--brand-muted': `${branding.primaryColor || '#EA601A'}15`,
      '--brand-border': `${branding.primaryColor || '#EA601A'}33`,
      '--brand-ring': `${branding.primaryColor || '#EA601A'}33`,
      '--brand-shadow': `${branding.primaryColor || '#EA601A'}33`,
    } as React.CSSProperties
  }, [useBranding, branding])

  // Show a neutral loading state to prevent flashing the platform accent color.
  if (isLoading) {
    return <CustomerRouteSkeleton pathname={pathname} />
  }

  // Wrap the children in the theme provider
  return (
    <CustomerThemeContext.Provider value={{ branding, useBranding, themeVars }}>
      <GuestThemeScope branding={branding ? { ...branding, guestAppearance } : { guestAppearance }} themeVars={themeVars}>
        {children}
      </GuestThemeScope>
    </CustomerThemeContext.Provider>
  )
}
