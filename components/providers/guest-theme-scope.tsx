"use client"

import { useEffect, type CSSProperties, type ReactNode } from "react"
import { resolveGuestBrandForeground } from "@/lib/guest-branding-colors"

type GuestThemeScopeProps = { branding?: any; children: ReactNode; themeVars?: CSSProperties }

export function GuestThemeScope({ branding, children, themeVars: suppliedThemeVars }: GuestThemeScopeProps) {
  const primary = branding?.primaryColor || "#EA601A"
  const useBranding = Boolean(branding?.enabled)
  const themeVars = suppliedThemeVars || (useBranding
    ? ({
        "--primary": primary,
        "--primary-foreground": resolveGuestBrandForeground(primary),
        "--brand-primary": primary,
        "--brand-secondary": branding.secondaryColor || "#2B304C",
        "--brand-accent": branding.accentColor || "#FB923C",
        "--brand-gradient-from": primary,
        "--brand-gradient-to": branding.accentColor || "#ff8c42",
        "--brand-text-on-brand": resolveGuestBrandForeground(primary),
      } as CSSProperties)
    : undefined)

  useEffect(() => {
    const body = document.body
    body.setAttribute("data-guest-appearance", branding?.guestAppearance === "dark" ? "dark" : "light")
    return () => body.removeAttribute("data-guest-appearance")
  }, [branding?.guestAppearance])

  return (
    <div
      className="customer-menu-theme"
      data-guest-appearance={branding?.guestAppearance === "dark" ? "dark" : "light"}
      style={themeVars}
    >
      {children}
    </div>
  )
}
