"use client"

import { useGuestTranslation } from "@/components/providers/guest-language-provider"

export default function MenuTranslationNotice() {
  const { t } = useGuestTranslation()
  return (
    <div className="my-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground" data-testid="menu-translation-attribution">
      <details className="max-w-prose">
        <summary className="cursor-pointer">{t("menuTranslation.automatic")}</summary>
        <p className="mt-2 leading-relaxed">{t("menuTranslation.disclaimer")}</p>
        <a className="mt-1 inline-block underline" href="https://developers.cloudflare.com/workers-ai/models/m2m100-1.2b/" target="_blank" rel="noopener noreferrer">{t("menuTranslation.details")}</a>
      </details>
    </div>
  )
}
