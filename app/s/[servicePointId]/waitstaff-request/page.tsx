"use client"

import { useMemo, useState } from "react"
import { useRouter, useParams, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  CreditCard,
  QrCode,
  Receipt,
  UtensilsCrossed,
  UserCheck,
} from "lucide-react"
import { useCustomerGuestRealtime } from "@/components/providers/customer-guest-realtime-provider"
import {
  DEFAULT_WAITSTAFF_REQUEST_REASON,
  isWaitstaffRequestReasonId,
  type WaitstaffRequestReasonId,
} from "@/lib/waitstaff-request-reasons"
import { useGuestLanguage } from "@/components/providers/guest-language-provider"
import { usePublicBusinessConfig } from "@/components/providers/guest-public-config-provider"

function normalizeTableNumber(raw: string) {
  const val = (raw || "").trim()
  if (!val) return ""
  if (/^\d+$/.test(val)) return `table-${val}`
  return val
}

const QUICK_REQUESTS: Array<{
  reason: WaitstaffRequestReasonId
  labelKey: string
  icon: typeof Bell
}> = [
  { reason: "Customer neeed Assistance", labelKey: "waitstaff.generalAssistance", icon: UtensilsCrossed },
  { reason: "Bill request", labelKey: "waitstaff.requestBill", icon: Receipt },
  { reason: "Delayed order", labelKey: "waitstaff.delayedOrder", icon: Clock3 },
  { reason: "Other reasons", labelKey: "waitstaff.otherReasons", icon: CircleHelp },
]

const FAQ_ITEMS = [
  { key: "placeOrder", icon: UtensilsCrossed },
  { key: "trackOrder", icon: Bell },
  { key: "payment", icon: CreditCard },
  { key: "allergies", icon: CircleHelp },
] as const

export default function WaiterRequestPage() {
  const { t } = useGuestLanguage()
  const { data: businessConfig, loading: configLoading } = usePublicBusinessConfig()
  const callWaiterEnabled = configLoading || (
    businessConfig?.orderingPreferences?.callWaiterEnabled ?? businessConfig?.settings?.callWaiterEnabled ?? true
  )
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  const rawTableId = params.servicePointId as string
  const servicePointLabel = useMemo(
    () => normalizeTableNumber(rawTableId || ""),
    [rawTableId],
  )

  const [selectedReason, setSelectedReason] = useState<WaitstaffRequestReasonId>(() => {
    const requestedReason = searchParams.get("reason")
    return isWaitstaffRequestReasonId(requestedReason)
      ? requestedReason
      : DEFAULT_WAITSTAFF_REQUEST_REASON
  })
  const { waitstaff, notifications } = useCustomerGuestRealtime()
  const {
    currentRequest: activeCall,
    isSubmitting: isLoading,
    error,
    countdown,
    expiredSession,
    submitRequest,
  } = waitstaff
  const isSessionExpired = notifications.sessionValidity === "expired" || expiredSession
  const isSessionChecking = notifications.sessionValidity === "checking"
  const status = activeCall?.status || null
  const waiterName = activeCall?.acknowledgedByName?.trim() || activeCall?.claimedByName?.trim()
  const displayState = isLoading
    ? "sending"
    : error && !activeCall
      ? "error"
      : status || "idle"
  const canCallAgain = !activeCall || status === "resolved" || status === "missed"
  const buttonDisabled = isLoading || !canCallAgain || isSessionChecking

  const statusTitle =
    displayState === "sending" ? t("waitstaff.sendingRequest")
      : displayState === "pending" ? t("waitstaff.requested")
        : displayState === "acknowledged" ? t("waitstaff.acknowledged")
          : displayState === "resolved" ? t("waitstaff.completed")
            : displayState === "missed" ? t("waitstaff.expired")
              : displayState === "error" ? t("waitstaff.notSent")
                : t("waitstaff.requestTitle")
  const statusMessage =
    displayState === "sending" ? t("waitstaff.pleaseWait")
      : displayState === "pending" ? t("waitstaff.requestedDescription")
        : displayState === "acknowledged" ? waiterName ? t("waitstaff.acknowledgedBy", { name: waiterName }) : t("waitstaff.acknowledgedGeneric")
          : displayState === "resolved" ? t("waitstaff.completedDescription")
            : displayState === "missed" ? t("waitstaff.requestExpiredDescription")
              : displayState === "error" ? t("waitstaff.notSentDescription")
                : t("waitstaff.requestGuidance")

  const handleRequestWaiter = () => {
    if (isSessionExpired || isSessionChecking || !canCallAgain) return
    void submitRequest(selectedReason, servicePointLabel)
  }

  return (
    <main className="min-h-screen bg-background pb-5">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3.5">
          <button
            onClick={() => router.back()}
            className="rounded-full p-2 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("accessibility.goBack")}
          >
            <ArrowLeft className="h-5 w-5 text-foreground" />
          </button>
          <h1 className="flex-1 text-lg font-bold tracking-tight text-foreground">{t("help.title")}</h1>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-6 px-4 pb-8 pt-5 sm:space-y-8 sm:pt-7">
        <section
          aria-labelledby="help-support-heading"
          className="relative isolate overflow-hidden rounded-[1.65rem] bg-linear-to-br from-neutral-950 via-stone-800 to-neutral-950 px-5 py-6 text-white shadow-lg sm:px-8 sm:py-8"
        >
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_10%,rgba(255,255,255,.16),transparent_38%),radial-gradient(ellipse_at_18%_75%,rgba(255,255,255,.08),transparent_45%)]" />
          <div aria-hidden="true" className="absolute -right-10 -top-20 -z-10 h-56 w-56 rounded-full border border-white/10 bg-white/5 blur-2xl" />
          <p className="mb-2 text-xs font-bold uppercase tracking-[.18em] text-white/75">{t("help.title")}</p>
          <h2 id="help-support-heading" className="max-w-xl text-[1.8rem] font-black leading-tight tracking-tight sm:text-4xl">
            {t("help.welcomeHeading")}
          </h2>
          <div className="mt-3 h-1 w-10 rounded-full bg-[var(--brand-primary,var(--color-primary))]" />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/85 sm:text-base">{t("help.welcomeDescription")}</p>
        </section>

        {callWaiterEnabled && !isSessionExpired && (
          <section data-testid="assistance-card" aria-labelledby="assistance-heading" className="overflow-hidden rounded-[1.65rem] border border-[var(--brand-primary,var(--color-primary))]/20 bg-card text-card-foreground shadow-lg">
            <div aria-hidden="true" className="h-1 w-full" style={{ backgroundImage: "linear-gradient(90deg, var(--brand-gradient-from, var(--color-primary)), var(--brand-gradient-to, var(--color-accent)))" }} />
            <div className="p-5 sm:p-7">
            <div className="flex items-center gap-4 sm:gap-6">
              <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-muted,hsl(var(--secondary)))] text-[var(--brand-primary,var(--color-primary))] sm:h-16 sm:w-16">
                <Bell className="h-7 w-7 sm:h-8 sm:w-8" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="assistance-heading" className="text-xl font-black tracking-tight sm:text-2xl">{t("help.assistanceTitle")}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">{t("help.assistanceDescription")}</p>
              </div>
            </div>

            {activeCall && (
              <div
                data-testid="waitstaff-request-dialog"
                data-state={displayState}
                className={`mt-5 rounded-2xl border p-4 ${
                  status === "acknowledged"
                    ? "border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100"
                    : status === "resolved"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100"
                      : "border-border bg-secondary/60 text-foreground"
                }`}
                aria-live="polite"
              >
                <div className="flex items-center gap-3">
                  {displayState === "acknowledged" ? <UserCheck className="h-5 w-5 shrink-0" aria-hidden="true" /> : displayState === "resolved" ? <Check className="h-5 w-5 shrink-0" aria-hidden="true" /> : <Bell className="h-5 w-5 shrink-0" aria-hidden="true" />}
                  <div><h3 className="font-bold">{statusTitle}</h3><p className="text-sm leading-relaxed opacity-80">{statusMessage}</p></div>
                </div>
                {(status === "pending" || status === "acknowledged") && countdown && !isLoading && <p className="mt-3 text-sm opacity-80">{t("waitstaff.requestAgainIn", { countdown })}</p>}
              </div>
            )}

            {error && (
              <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error || t("waitstaff.notSentDescription")}</span>
              </div>
            )}

            {canCallAgain && (
              <button
                type="button"
                onClick={handleRequestWaiter}
                disabled={buttonDisabled}
                className="mt-5 flex min-h-14 w-full items-center justify-center gap-3 rounded-full px-5 font-bold text-[var(--brand-text-on-brand,var(--brand-text,white))] shadow-md transition hover:opacity-90 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] focus-visible:ring-offset-2"
                style={{ backgroundImage: "linear-gradient(120deg, var(--brand-gradient-from, var(--color-primary)), var(--brand-gradient-to, var(--color-accent)))" }}
              >
                {isLoading ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : <Bell className="h-5 w-5" aria-hidden="true" />}
                <span>{isLoading ? t("waitstaff.sendingRequest") : error ? t("common.retry") : t("help.requestWaitstaff")}</span>
                {!isLoading && <ArrowRight className="ml-auto h-5 w-5" aria-hidden="true" />}
              </button>
            )}
            </div>
          </section>
        )}

        {callWaiterEnabled && isSessionExpired && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center dark:border-amber-900 dark:bg-amber-950/30" aria-live="polite">
            <QrCode className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-foreground">{t("waitstaff.requestWaitstaff")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("errors.sessionExpired")}</p>
            <button type="button" onClick={() => router.push("/scan")} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-secondary px-4 text-sm font-bold text-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <QrCode className="h-4 w-4" aria-hidden="true" />{t("waitstaff.scanQr")}
            </button>
          </section>
        )}

        {callWaiterEnabled && !isSessionExpired && (
          <section aria-labelledby="quick-request-heading" className="space-y-3">
            <h2 id="quick-request-heading" className="text-lg font-bold tracking-tight text-foreground">{t("help.quickRequestTitle")}</h2>
            <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2 sm:gap-3">
              {QUICK_REQUESTS.map(({ reason, labelKey, icon: Icon }) => {
                const selected = selectedReason === reason
                return (
                  <button
                    key={reason}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedReason(reason)}
                    className={`flex min-h-14 items-center gap-3 rounded-2xl border px-3.5 py-3 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] focus-visible:ring-offset-2 ${selected ? "border-[var(--brand-primary,var(--color-primary))] bg-[var(--brand-primary,var(--color-primary))]/5 ring-1 ring-[var(--brand-primary,var(--color-primary))]/20" : "border-border bg-card hover:border-[var(--brand-primary,var(--color-primary))]/40 hover:shadow-md"}`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-muted,hsl(var(--secondary)))] text-[var(--brand-primary,var(--color-primary))]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">{t(labelKey)}</span>
                    {selected ? <Check className="h-4 w-4 shrink-0 text-[var(--brand-primary,var(--color-primary))]" aria-hidden="true" /> : <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </section>
        )}

        <section aria-labelledby="faq-heading" className="border-t border-border pt-5 sm:pt-6">
          <div className="mb-4 flex items-start gap-3">
            <div aria-hidden="true" className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-muted,hsl(var(--secondary)))] text-[var(--brand-primary,var(--color-primary))]"><CircleHelp className="h-6 w-6" /></div>
            <div>
              <h2 id="faq-heading" className="text-lg font-bold tracking-tight text-foreground">{t("help.faqTitle")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("help.faqDescription")}</p>
            </div>
          </div>
          <div className="space-y-2.5">
            {FAQ_ITEMS.map(({ key, icon: Icon }) => (
              <details key={key} className="group rounded-2xl border border-border bg-card shadow-sm open:shadow-md">
                <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-2xl px-3.5 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-muted,hsl(var(--secondary)))] text-[var(--brand-primary,var(--color-primary))]"><Icon className="h-5 w-5" /></span>
                  <span className="flex-1 text-sm font-semibold leading-snug text-foreground sm:text-base">{t(`help.${key}Question`)}</span>
                  <ChevronDown className="h-5 w-5 shrink-0 text-[var(--brand-primary,var(--color-primary))] transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <p className="px-4 pb-4 pl-[4.25rem] text-sm leading-relaxed text-muted-foreground">{t(`help.${key}Answer`)}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
