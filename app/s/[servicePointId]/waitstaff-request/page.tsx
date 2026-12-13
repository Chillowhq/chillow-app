"use client"

import { useMemo, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Loader2,
  QrCode,
  UserCheck,
} from "lucide-react"
import { getTableMenuUrl } from "@/lib/customer-routes"
import { getBusinessId } from "@/lib/business-info"
import { useCustomerGuestRealtime } from "@/components/providers/customer-guest-realtime-provider"
import {
  DEFAULT_WAITSTAFF_REQUEST_REASON,
  WAITSTAFF_REQUEST_REASONS,
  isWaitstaffRequestReasonId,
  type WaitstaffRequestReasonId,
} from "@/lib/waitstaff-request-reasons"

// The previous route only offered a request form. These answers are added here
// without changing the existing guest request or order workflows.
const FAQS = [
  {
    question: "How do I place an order?",
    answer:
      "Browse the menu, add your items to the cart, and follow the checkout steps to place your order. Available options depend on the venue.",
  },
  {
    question: "How do I track my order?",
    answer:
      "Open Order Status from your order confirmation. If you have an active order, you may also see an order tracker in the guest menu.",
  },
  {
    question: "How can I pay?",
    answer:
      "You'll see the payment methods available for your order at checkout. These can vary by venue and order type. Ask our team if you need help.",
  },
  {
    question: "What if I have food allergies?",
    answer:
      "Please check the menu information and speak to a team member about your allergies before ordering. They can help you confirm what is suitable.",
  },
] as const

function normalizeTableNumber(raw: string) {
  const val = (raw || "").trim()
  if (!val) return ""
  if (/^\d+$/.test(val)) return `table-${val}`
  return val
}

function FAQSection() {
  return (
    <section aria-labelledby="help-faq-title">
      <div className="mb-4">
        <h2
          id="help-faq-title"
          className="text-xl font-black tracking-tight text-foreground"
        >
          Frequently asked questions
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Quick answers to common questions.
        </p>
      </div>
      <div className="divide-y divide-border/70 overflow-hidden rounded-[1.5rem] border border-border bg-card">
        {FAQS.map((faq) => (
          <details key={faq.question} className="group">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-foreground outline-none transition-colors hover:bg-secondary/40 focus-visible:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-primary,var(--color-primary))] motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
              <span>{faq.question}</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <p className="px-5 pb-5 pr-12 text-sm leading-7 text-muted-foreground">
              {faq.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  )
}

export default function WaiterRequestPage() {
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  const rawTableId = params.servicePointId as string
  const activeBusinessId = getBusinessId()
  const servicePointLabel = useMemo(
    () => normalizeTableNumber(rawTableId || ""),
    [rawTableId],
  )

  const [selectedReason, setSelectedReason] =
    useState<WaitstaffRequestReasonId>(() => {
      const requestedReason = searchParams.get("reason")
      return isWaitstaffRequestReasonId(requestedReason)
        ? requestedReason
        : DEFAULT_WAITSTAFF_REQUEST_REASON
    })

  const {
    currentRequest: activeCall,
    isSubmitting: isLoading,
    isRecovering,
    recoveryError,
    error,
    countdown,
    expiredSession: isSessionExpired,
    submitRequest,
    refresh,
  } = useCustomerGuestRealtime().waitstaff

  const status = activeCall?.status || null
  const waiterName =
    activeCall?.acknowledgedByName?.trim() || activeCall?.claimedByName?.trim()

  const displayState = isSessionExpired
    ? "expired"
    : isLoading
      ? "sending"
      : isRecovering
        ? "recovering"
        : recoveryError && !activeCall
          ? "recovery-error"
          : error && !activeCall
            ? "error"
            : status || "idle"

  const canCallAgain =
    !activeCall || status === "resolved" || status === "missed"
  const hasActiveRequest = status === "pending" || status === "acknowledged"
  const buttonDisabled =
    isLoading || isRecovering || recoveryError || !canCallAgain

  const statusTitle =
    displayState === "sending"
      ? "Sending your request"
      : displayState === "recovering"
        ? "Checking your requests"
        : displayState === "recovery-error"
          ? "Unable to check requests"
          : displayState === "pending"
            ? "Waitstaff requested"
            : displayState === "acknowledged"
              ? "Request acknowledged"
              : displayState === "resolved"
                ? "Request completed"
                : displayState === "missed"
                  ? "Request expired"
                  : displayState === "error"
                    ? "Request not sent"
                    : displayState === "expired"
                      ? "Your session has expired"
                      : "Need assistance?"

  const statusMessage =
    displayState === "sending"
      ? "We're notifying the team. Please keep this page open."
      : displayState === "recovering"
        ? "Checking whether you already have an active request."
        : displayState === "recovery-error"
          ? "We couldn't check for an existing request. Retry the status check before sending another one."
          : displayState === "pending"
            ? "The team has been notified. Someone will be with you shortly."
            : displayState === "acknowledged"
              ? `${waiterName || "A team member"} has seen your request.`
              : displayState === "resolved"
                ? "Your request has been handled. You can ask for more help if you need it."
                : displayState === "missed"
                  ? "This request expired before it could be handled. You can try again."
                  : displayState === "error"
                    ? "We couldn't notify the team. Your guest session remains open."
                    : displayState === "expired"
                      ? "Rescan the QR code at your service point to request assistance."
                      : "We're here to help, right where you are."

  const StateIcon =
    displayState === "recovering" || displayState === "sending"
      ? Loader2
      : displayState === "acknowledged"
        ? UserCheck
        : displayState === "resolved"
          ? CheckCircle2
          : displayState === "pending"
            ? Clock3
            : displayState === "missed" ||
                displayState === "error" ||
                displayState === "recovery-error"
              ? AlertCircle
              : displayState === "expired"
                ? QrCode
                : Bell

  const statusTone =
    displayState === "pending" || displayState === "acknowledged"
      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
      : displayState === "resolved"
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
        : displayState === "missed" || displayState === "expired"
          ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
          : displayState === "error" || displayState === "recovery-error"
            ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
            : "bg-[var(--brand-muted,#FFF3E8)] text-[var(--brand-primary,var(--color-primary))]"

  const handleRequestWaiter = () => {
    if (buttonDisabled || isSessionExpired) return
    void submitRequest(selectedReason, servicePointLabel)
  }

  return (
    <main className="min-h-dvh bg-background pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(5rem,calc(4rem+env(safe-area-inset-right)))] sm:pl-6">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] motion-reduce:transition-none"
            aria-label="Go back"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="text-lg font-bold tracking-tight text-foreground">
            Help &amp; Support
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-8 px-[max(1rem,env(safe-area-inset-left))] pt-7 sm:px-6 sm:pt-9">
        <section aria-labelledby="help-welcome-title" className="space-y-2">
          <h2
            id="help-welcome-title"
            className="text-[1.75rem] font-black leading-tight tracking-tight text-foreground sm:text-3xl"
          >
            How can we help you?
          </h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
            Find quick answers or request assistance from our team.
          </p>
        </section>

        <section
          aria-labelledby="help-assistance-title"
          data-testid="waitstaff-request-dialog"
          data-state={displayState}
          className="overflow-hidden rounded-[1.75rem] border border-[var(--brand-border,#F1D9CA)] bg-card shadow-sm"
        >
          <div
            className="h-1 bg-linear-to-r from-[var(--brand-gradient-from,var(--color-primary))] to-[var(--brand-gradient-to,var(--color-accent))]"
            aria-hidden="true"
          />
          <div className="space-y-5 p-5 sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${statusTone}`}>
                <StateIcon
                  className={`h-6 w-6 ${
                    displayState === "sending" || displayState === "recovering"
                      ? "animate-spin motion-reduce:animate-none"
                      : ""
                  }`}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <div role="status" aria-live="polite" aria-atomic="true">
                  <h3
                    id="help-assistance-title"
                    className="text-lg font-black tracking-tight text-foreground"
                  >
                    {statusTitle}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {statusMessage}
                  </p>
                </div>
              </div>
            </div>

            {hasActiveRequest && !isLoading && !isRecovering && (
              <div className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold ${statusTone}`}>
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {status === "acknowledged"
                    ? "A team member has acknowledged your request."
                    : "An assistance request is already active."}
                </span>
              </div>
            )}

            {hasActiveRequest && countdown && !isLoading && (
              <p className="text-xs leading-5 text-muted-foreground">
                You can request help again after resolution or expiry.
                <span className="ml-1 font-mono font-semibold tabular-nums text-foreground" aria-label="Time remaining">
                  {countdown}
                </span>
              </p>
            )}

            {canCallAgain &&
              !isSessionExpired &&
              !isRecovering &&
              !recoveryError && (
                <fieldset className="space-y-3 border-t border-border/70 pt-5">
                  <legend className="text-sm font-bold text-foreground">
                    What do you need help with?
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {WAITSTAFF_REQUEST_REASONS.map((reason) => {
                      const selected = selectedReason === reason.id
                      return (
                        <button
                          key={reason.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedReason(reason.id)}
                          disabled={isLoading}
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] focus-visible:ring-offset-2 disabled:opacity-60 motion-reduce:transition-none ${
                            selected
                              ? "border-[var(--brand-primary,var(--color-primary))] bg-[var(--brand-muted,#FFF3E8)] text-foreground"
                              : "border-border bg-background text-foreground hover:bg-secondary/60"
                          }`}
                        >
                          {selected && (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--brand-primary,var(--color-primary))]"
                              aria-hidden="true"
                            />
                          )}
                          {reason.label}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              )}

            {error && !isSessionExpired && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {isSessionExpired ? (
              <button
                type="button"
                onClick={() => router.push("/scan")}
                className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary,var(--color-primary))] px-5 text-sm font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] focus-visible:ring-offset-2 motion-reduce:transition-none"
              >
                <QrCode className="h-5 w-5" aria-hidden="true" />
                Scan QR code
              </button>
            ) : recoveryError && !activeCall ? (
              <button
                type="button"
                onClick={() => void refresh()}
                className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-secondary px-5 text-sm font-bold text-foreground transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] focus-visible:ring-offset-2 motion-reduce:transition-none"
              >
                <Clock3 className="h-5 w-5" aria-hidden="true" />
                Check request status again
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestWaiter}
                disabled={buttonDisabled}
                className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-[var(--brand-gradient-from,var(--color-primary))] to-[var(--brand-gradient-to,var(--color-accent))] px-5 text-sm font-bold text-white shadow-sm transition-[opacity,box-shadow] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
              >
                {isLoading || isRecovering ? (
                  <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <Bell className="h-5 w-5" aria-hidden="true" />
                )}
                {isLoading
                  ? "Sending request..."
                  : isRecovering
                    ? "Checking requests..."
                    : hasActiveRequest
                      ? "Request in progress"
                      : error
                        ? "Try again"
                        : "Request Waitstaff"}
              </button>
            )}
          </div>
        </section>

        <FAQSection />

        <button
          type="button"
          onClick={() => router.push(getTableMenuUrl(rawTableId, activeBusinessId))}
          className="flex min-h-12 w-full items-center justify-center rounded-xl text-sm font-semibold text-[var(--brand-primary,var(--color-primary))] transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,var(--color-primary))] motion-reduce:transition-none"
        >
          Back to Menu
        </button>
      </div>
    </main>
  )
}
