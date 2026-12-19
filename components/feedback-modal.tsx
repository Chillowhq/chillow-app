"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, useWatch } from "react-hook-form"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { GuestDialog } from "@/components/guest/overlays/GuestDialog"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/forms/Field"
import { FormNotice } from "@/components/forms/FormNotice"
import { Lock, ThumbsUp, CheckCircle2 } from "lucide-react"
import { apiClient } from "@/lib/axios-config"
import { classifyFormApiError, type FormApiError } from "@/lib/forms/api-error"
import { ensureSessionId } from "@/lib/guest-session"
import { motion, AnimatePresence } from "framer-motion"
import {
  feedbackModalSchema,
  getFeedbackModalDefaultValues,
  isFeedbackAlreadySubmittedConflict,
  toFeedbackPayload,
  type FeedbackModalFormValues,
} from "./feedback-modal.validation"
import { useGuestTranslation } from "@/components/providers/guest-language-provider"

interface FeedbackModalProps {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
  orderId: string
  businessId: string
  onSubmitted?: () => void
  /** Optional reservation URL for the "Book your next visit" CTA. */
  reservationUrl?: string
  /** Optional business display name shown in the success state. */
  businessName?: string
}

export function FeedbackModal({ isOpen, setIsOpen, orderId, businessId, onSubmitted, reservationUrl, businessName }: FeedbackModalProps) {
  const { t } = useGuestTranslation()
  const ratings = [
    { value: 1, label: t("feedback.terrible"), emoji: "😡", color: "bg-rose-50", ring: "ring-rose-100" },
    { value: 2, label: t("feedback.bad"), emoji: "😕", color: "bg-orange-50", ring: "ring-orange-100" },
    { value: 3, label: t("feedback.okay"), emoji: "😐", color: "bg-yellow-50", ring: "ring-yellow-100" },
    { value: 4, label: t("feedback.good"), emoji: "😊", color: "bg-green-50", ring: "ring-green-100" },
    { value: 5, label: t("feedback.excellent"), emoji: "🤩", color: "bg-emerald-50", ring: "ring-emerald-100" },
  ]
  const router = useRouter()
  const [submitted, setSubmitted] = useState(false)
  const [showGooglePrompt, setShowGooglePrompt] = useState(false)
  const [formError, setFormError] = useState<FormApiError | null>(null)
  const submissionInFlight = useRef(false)
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FeedbackModalFormValues>({
    resolver: zodResolver(feedbackModalSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true,
    defaultValues: getFeedbackModalDefaultValues(),
  })
  const rating = useWatch({ control, name: "rating" })
  const commentRegistration = register("comment")
  const dismissalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const interactionKeyRef = useRef(0)

  const clearDismissalTimer = () => {
    if (dismissalTimerRef.current) {
      clearTimeout(dismissalTimerRef.current)
      dismissalTimerRef.current = null
    }
  }

  useEffect(() => {
    interactionKeyRef.current += 1
    submissionInFlight.current = false
    clearDismissalTimer()
    setSubmitted(false)
    setShowGooglePrompt(false)
    setFormError(null)
    reset(getFeedbackModalDefaultValues())
  }, [orderId, businessId, reset])

  useEffect(() => {
    if (!isOpen) {
      interactionKeyRef.current += 1
      submissionInFlight.current = false
      clearDismissalTimer()
      setSubmitted(false)
      setShowGooglePrompt(false)
      setFormError(null)
      reset(getFeedbackModalDefaultValues())
    }

    return clearDismissalTimer
  }, [isOpen, reset])

  const submitFeedback = async (values: FeedbackModalFormValues) => {
    if (submissionInFlight.current) return

    submissionInFlight.current = true
    const interactionKey = interactionKeyRef.current
    setFormError(null)

    try {
      await apiClient.post(
        "/feedback",
        toFeedbackPayload(values, {
          orderId,
          businessId,
          sessionId: ensureSessionId(),
        }),
      )

      if (interactionKey === interactionKeyRef.current) handleSuccess(values.rating)
    } catch (error) {
      if (interactionKey !== interactionKeyRef.current) return
      if (isFeedbackAlreadySubmittedConflict(error)) {
        handleSuccess(values.rating)
        return
      }
      const fallbackMessage = error instanceof Error && error.message
        ? error.message
        : t("feedback.error")
      setFormError(classifyFormApiError(error, fallbackMessage))
    } finally {
      if (interactionKey === interactionKeyRef.current) submissionInFlight.current = false
    }
  }

  const handleSuccess = (submittedRating: number) => {
    setSubmitted(true)
    
    // If a reservationUrl is provided (restaurant flow), show the
    // "Book your next visit" success state. Do NOT call onSubmitted yet —
    // let the user see the success state and choose to rebook or close.
    if (reservationUrl) {
      return
    }

    // Non-restaurant flow (hotel or no reservation URL): use the existing
    // Google Review prompt / auto-close behaviour, and notify the parent.
    if (onSubmitted) onSubmitted()

    if (submittedRating >= 4) {
      setShowGooglePrompt(true)
    } else {
      clearDismissalTimer()
      dismissalTimerRef.current = setTimeout(() => {
        dismissalTimerRef.current = null
        setIsOpen(false)
      }, 3000)
    }
  }

  /** Called when the user dismisses the restaurant success state. */
  const handleDismissSuccess = () => {
    if (onSubmitted) onSubmitted()
    setIsOpen(false)
  }

  const activeRating = ratings.find(r => r.value === rating)

  // Subtitle/Prompt text based on rating
  const feedbackPrompt = rating >= 4 ? t("feedback.positivePrompt") : (rating > 0 ? t("feedback.negativePrompt") : t("feedback.prompt"))
  const commentPlaceholder = rating >= 4 ? t("feedback.positiveCommentPlaceholder") : t("feedback.commentPlaceholder")

  if (submitted) {
    // Restaurant success state with rebooking CTA
    if (reservationUrl) {
      return (
        <GuestDialog
          open={isOpen}
          onOpenChange={(open) => {
            if (!open) handleDismissSuccess()
          }}
          title={t("feedback.success")}
          description={t("feedback.sentTo", { business: businessName || t("utility.business") })}
          contentClassName="sm:max-w-md w-[calc(100%-2rem)] text-center p-8 border-border shadow-2xl rounded-[32px]"
        >
            <div className="flex flex-col items-center gap-4 py-4">
              <motion.div 
                initial={{ scale: 0 }} 
                animate={{ scale: 1 }} 
                className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-2 shadow-inner"
              >
                <CheckCircle2 className="w-10 h-10 text-green-600" />
              </motion.div>
              <h2 className="text-3xl font-extrabold tracking-tight text-foreground">{t("feedback.success")}</h2>
              <p className="text-muted-foreground font-medium text-sm">
                {t("feedback.sentTo", { business: businessName || t("utility.business") })}
              </p>
              
              <div className="flex flex-col gap-3 mt-6 w-full">
                <Button
                  className="w-full rounded-2xl h-14 font-bold bg-black text-white hover:bg-black/80 shadow-xl shadow-black/20"
                  onClick={() => {
                    if (onSubmitted) onSubmitted()
                    setIsOpen(false)
                    router.push(reservationUrl)
                  }}
                >
                  {t("feedback.bookNextVisit")}
                </Button>
                <Button
                  variant="outline"
                  className="w-full rounded-2xl h-14 font-bold border-border bg-card text-card-foreground hover:bg-secondary"
                  onClick={handleDismissSuccess}
                >
                  {t("feedback.continueDining")}
                </Button>
              </div>
            </div>
        </GuestDialog>
      )
    }

    // Non-restaurant: existing Google Review / thank-you state
    return (
      <GuestDialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setIsOpen(false)
        }}
        title={t("feedback.success")}
        description={showGooglePrompt ? t("feedback.googlePrompt") : t("feedback.description", { business: businessName || t("utility.business") })}
        contentClassName="sm:max-w-md w-[calc(100%-2rem)] text-center p-8 border-border shadow-2xl rounded-[32px]"
      >
          {showGooglePrompt ? (
            <div className="flex flex-col items-center gap-4">
              <motion.div 
                initial={{ scale: 0 }} 
                animate={{ scale: 1 }} 
                className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-2 shadow-inner"
              >
                <ThumbsUp className="w-10 h-10 text-green-600" />
              </motion.div>
              <h2 className="text-3xl font-extrabold tracking-tight text-foreground">{t("feedback.success")}</h2>
              <p className="text-muted-foreground font-medium text-sm">{t("feedback.googlePrompt")}</p>
              <p className="text-sm font-bold mt-2 text-foreground">{t("feedback.googleAsk")}</p>
              
              <div className="flex gap-3 mt-6 w-full">
                <Button variant="outline" className="flex-1 rounded-2xl h-14 font-bold border-border text-muted-foreground hover:bg-secondary" onClick={() => setIsOpen(false)}>
                  {t("feedback.noThanks")}
                </Button>
                <Button className="flex-1 bg-black hover:bg-black/80 text-white rounded-2xl h-14 font-bold shadow-xl shadow-black/20" onClick={() => {
                  window.open("https://google.com", "_blank")
                  setIsOpen(false)
                }}>
                  {t("feedback.leaveReview")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 py-8">
              <motion.div 
                initial={{ scale: 0 }} 
                animate={{ scale: 1 }} 
                className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mb-2 text-4xl shadow-inner"
              >
                🙏
              </motion.div>
              <h2 className="text-3xl font-extrabold tracking-tight text-foreground">{t("feedback.success")}</h2>
              <p className="text-muted-foreground font-medium text-sm">{t("feedback.description", { business: businessName || t("utility.business") })}</p>
            </div>
          )}
      </GuestDialog>
    )
  }

  return (
    <GuestDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) setIsOpen(false)
      }}
      title={t("feedback.title")}
      description={feedbackPrompt}
      contentClassName="sm:max-w-md w-[calc(100%-2rem)] p-0 border border-border bg-card shadow-2xl rounded-[32px] overflow-hidden"
    >
        <div className="flex flex-col max-h-[80vh]">
          {/* Header */}
          <div className="pt-6 pb-4 px-6 flex flex-col items-center shrink-0">
            <AnimatePresence mode="popLayout">
              {activeRating ? (
                <motion.div
                  key="active-emoji"
                  initial={{ scale: 0.5, y: 20, opacity: 0 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  exit={{ scale: 0.5, y: -20, opacity: 0 }}
                  className={`w-20 h-20 bg-white rounded-full flex items-center justify-center text-5xl shadow-xl ring-4 mb-4 ${activeRating.ring}`}
                >
                  {activeRating.emoji}
                </motion.div>
              ) : (
                <motion.div
                  key="default-icon"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-16 h-16 bg-muted rounded-full flex items-center justify-center text-4xl shadow-sm mb-4"
                >
                  👋
                </motion.div>
              )}
            </AnimatePresence>
            
            <h2 className="text-3xl font-extrabold tracking-tight text-foreground mb-2">{t("feedback.title")}</h2>
            <p className="text-sm font-medium text-muted-foreground">{feedbackPrompt}</p>
          </div>

          {/* Scrollable Content Area */}
          <div className="flex-1 overflow-y-auto px-6 pb-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]" aria-busy={isSubmitting}>
            {/* Rating Selector */}
            <Controller
              control={control}
              name="rating"
              render={({ field }) => (
                <fieldset
                  aria-describedby={errors.rating ? "feedback-rating-error" : undefined}
                  aria-invalid={errors.rating ? true : undefined}
                >
                  <legend className="sr-only">{t("feedback.ratingLabel")}</legend>
                  <div className="flex justify-between items-center gap-2 mb-8 mt-2" role="group" aria-label={t("feedback.ratingLabel")}>
                    {ratings.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        ref={r.value === 1 ? field.ref : undefined}
                        onBlur={field.onBlur}
                        onClick={() => {
                          field.onChange(r.value)
                          setFormError(null)
                        }}
                        disabled={isSubmitting}
                        aria-label={r.label}
                        aria-pressed={rating === r.value}
                        className="flex flex-col items-center gap-2 group focus:outline-none"
                      >
                        <motion.div
                          animate={{
                            scale: rating === r.value ? 1.2 : 1,
                            opacity: rating === 0 || rating === r.value ? 1 : 0.4
                          }}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          className="text-4xl sm:text-5xl drop-shadow-sm group-hover:drop-shadow-md transition-all duration-300"
                        >
                          {r.emoji}
                        </motion.div>
                        <span className={`text-[10px] sm:text-xs font-semibold transition-colors ${rating === r.value ? "text-foreground" : "text-muted-foreground"}`}>
                          {r.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
            />
            {errors.rating ? (
              <p id="feedback-rating-error" className="text-sm text-red-500 text-center font-medium mt-4" aria-live="polite">
                {t("validation.required")}
              </p>
            ) : null}

            <AnimatePresence>
              {rating > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex flex-col gap-5 overflow-hidden"
                >
                  {/* Comment Area */}
                  <Field
                    id="feedback-comment"
                    label={<span className="sr-only">{t("feedback.commentLabel")}</span>}
                  >
                    {(controlProps) => (
                      <textarea
                        {...commentRegistration}
                        {...controlProps}
                        className="w-full h-24 p-4 text-sm rounded-2xl border border-input bg-card text-card-foreground shadow-inner shadow-black/5 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                        placeholder={commentPlaceholder}
                        maxLength={500}
                        disabled={isSubmitting}
                        onChange={(event) => {
                          commentRegistration.onChange(event)
                          setFormError(null)
                        }}
                      />
                    )}
                  </Field>

                </motion.div>
              )}
            </AnimatePresence>

            {formError ? (
              <FormNotice className="mt-4" tone={formError.kind === "rate_limit" ? "warning" : "error"}>
                {t("feedback.error")}
              </FormNotice>
            ) : null}

            <Button
              className="w-full h-14 rounded-2xl text-base font-bold text-[var(--brand-text-on-brand,white)] hover:brightness-90 shadow-lg mt-6"
              style={{ backgroundColor: "var(--brand-primary, #EA601A)" }}
              onClick={() => void handleSubmit(submitFeedback)()}
              disabled={isSubmitting}
            >
              {isSubmitting ? t("feedback.submitting") : t("feedback.submit")}
            </Button>
          </div>

          {/* Footer */}
          <div className="shrink-0 py-4 border-t border-border bg-secondary flex justify-center items-center gap-2 text-xs font-medium text-muted-foreground">
            <Lock className="w-3 h-3" />
            {t("feedback.anonymous")}
          </div>
        </div>
    </GuestDialog>
  )
}
