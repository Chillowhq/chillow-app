"use client"

import type { CSSProperties } from "react"
import { Languages } from "lucide-react"
import { useGuestLanguage } from "@/components/providers/guest-language-provider"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export default function GuestLanguageSelector({ variant = "compact", contentStyle }: {
  variant?: "compact" | "menu"
  contentStyle?: CSSProperties
}) {
  const { availableLanguages, language, setLanguage, t } = useGuestLanguage()

  if (variant === "compact" && availableLanguages.length < 2) return null

  const isMenu = variant === "menu"

  return (
    <Select value={language} onValueChange={setLanguage}>
      <SelectTrigger
        data-testid={isMenu ? "guest-utility-language" : undefined}
        aria-label={t("accessibility.languageSelector")}
        className={isMenu
          ? "min-h-17 w-full cursor-pointer gap-3 rounded-2xl border-border/60 bg-background/40 px-4 py-3 text-left shadow-none transition-colors hover:bg-secondary/65 data-[state=open]:border-ring data-[state=open]:bg-secondary/65 motion-reduce:transition-none"
          : "min-h-10 w-auto gap-2 rounded-full border-border bg-background/90 px-3 text-xs font-bold text-foreground shadow-sm backdrop-blur-sm"}
      >
        <span className={isMenu ? "flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground" : "text-[var(--brand-primary,#EA601A)]"}>
          <Languages className={isMenu ? "size-5" : "size-4"} aria-hidden="true" />
        </span>
        {isMenu && <span className="min-w-0 flex-1 text-sm font-black text-foreground">{t("language.select")}</span>}
        <span className={isMenu ? "max-w-[45%] truncate text-sm font-medium text-muted-foreground" : "truncate"}>
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent
        style={contentStyle}
        position="popper"
        align="end"
        sideOffset={6}
        collisionPadding={16}
        className="z-[60] max-h-[min(18rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] rounded-xl border-border bg-card p-1 text-foreground shadow-xl"
      >
        {availableLanguages.map((option) => (
          <SelectItem
            key={option.code}
            value={option.code}
            className="min-h-11 cursor-pointer rounded-lg pl-3 pr-9 text-sm font-medium focus:bg-secondary focus:text-foreground data-[state=checked]:bg-secondary data-[state=checked]:font-semibold"
          >
            {option.nativeName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
