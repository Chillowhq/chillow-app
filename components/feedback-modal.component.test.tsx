import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  push: vi.fn(),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock("@/lib/axios-config", () => ({ apiClient: { post: mocks.post } }))
vi.mock("@/lib/guest-session", () => ({ ensureSessionId: () => "guest-session" }))
vi.mock("@/components/providers/guest-language-provider", () => ({
  useGuestTranslation: () => ({
    t: (key: string, values?: Record<string, string>) => {
      const translations: Record<string, string> = {
        "feedback.title": "How was your visit?",
        "feedback.description": `Thanks for visiting ${values?.business ?? "the business"}.`,
        "feedback.sentTo": `Your feedback was sent to ${values?.business ?? "the business"}.`,
        "feedback.prompt": "Tap an emoji to rate your visit.",
        "feedback.positivePrompt": "What did you enjoy?",
        "feedback.negativePrompt": "What could we improve?",
        "feedback.commentPlaceholder": "Tell us more",
        "feedback.positiveCommentPlaceholder": "Tell us what you enjoyed",
        "feedback.commentLabel": "Comment",
        "feedback.ratingLabel": "Rating",
        "feedback.terrible": "Terrible",
        "feedback.bad": "Bad",
        "feedback.okay": "Okay",
        "feedback.good": "Good",
        "feedback.excellent": "Excellent",
        "feedback.submit": "Submit feedback",
        "feedback.submitting": "Submitting…",
        "feedback.success": "Thank you!",
        "feedback.googlePrompt": "Would you like to leave a Google review?",
        "feedback.googleAsk": "Your review helps other guests.",
        "feedback.noThanks": "No thanks",
        "feedback.leaveReview": "Leave a review",
        "feedback.bookNextVisit": "Book your next visit",
        "feedback.continueDining": "Continue",
        "feedback.anonymous": "Your feedback is anonymous.",
        "feedback.error": "We could not submit your feedback.",
        "utility.business": "the business",
        "validation.required": "Select a rating.",
      }
      return translations[key] ?? key
    },
  }),
}))
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: new Proxy({}, { get: (_, tag: string) => tag }),
}))

import { FeedbackModal } from "./feedback-modal"

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderFeedback(overrides: Partial<React.ComponentProps<typeof FeedbackModal>> = {}) {
  return render(
    <FeedbackModal
      isOpen
      setIsOpen={vi.fn()}
      orderId="order-1"
      businessId="business-1"
      {...overrides}
    />,
  )
}

describe("FeedbackModal", () => {
  it("selects a rating and validates before submitting", async () => {
    const user = userEvent.setup()
    const setIsOpen = vi.fn()
    renderFeedback({ setIsOpen })

    await user.click(screen.getByRole("button", { name: "Submit feedback" }))
    expect(mocks.post).not.toHaveBeenCalled()
    expect(screen.getByText("Select a rating.")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Good" }))
    expect(screen.getByRole("button", { name: "Good" }).getAttribute("aria-pressed")).toBe("true")
    expect(setIsOpen).not.toHaveBeenCalled()
  })

  it("keeps the dark modal surface readable for every selected rating", async () => {
    const user = userEvent.setup()
    renderFeedback()

    const dialog = screen.getByRole("dialog")
    expect(dialog.className).toContain("bg-card")
    expect(dialog.className).not.toMatch(/bg-(rose|orange|yellow|green|emerald)-50/)

    for (const label of ["Terrible", "Bad", "Okay", "Good", "Excellent"]) {
      await user.click(screen.getByRole("button", { name: label }))
      expect(dialog.className).toContain("bg-card")
      expect(dialog.className).not.toMatch(/bg-(rose|orange|yellow|green|emerald)-50/)
      expect(screen.getByRole("textbox").className).toContain("bg-card")
      expect(screen.getByRole("button", { name: "Submit feedback" }).getAttribute("style")).toContain("--brand-primary")
    }
  })

  it("submits valid feedback and shows the restaurant success state", async () => {
    const user = userEvent.setup()
    mocks.post.mockResolvedValueOnce({ data: {} })
    const setIsOpen = vi.fn()
    const onSubmitted = vi.fn()
    renderFeedback({ setIsOpen, onSubmitted, reservationUrl: "/reserve/en/demo", businessName: "Demo Bistro" })

    await user.click(screen.getByRole("button", { name: "Excellent" }))
    await user.type(screen.getByRole("textbox"), "Great service")
    await user.click(screen.getByRole("button", { name: "Submit feedback" }))

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/feedback", expect.objectContaining({
      orderId: "order-1",
      businessId: "business-1",
      overallRating: 5,
      comment: "Great service",
    })))
    expect(await screen.findByText("Book your next visit")).toBeTruthy()
    expect(onSubmitted).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Book your next visit" }))
    expect(onSubmitted).toHaveBeenCalledOnce()
    expect(mocks.push).toHaveBeenCalledWith("/reserve/en/demo")
  })

  it("prevents duplicate submissions and resets when the order changes", async () => {
    const user = userEvent.setup()
    let resolvePost: (() => void) | undefined
    mocks.post.mockImplementationOnce(() => new Promise<void>((resolve) => { resolvePost = resolve }))
    const view = renderFeedback()

    await user.click(screen.getByRole("button", { name: "Okay" }))
    const submit = screen.getByRole("button", { name: "Submit feedback" })
    await user.click(submit)
    await user.click(submit)
    expect(mocks.post).toHaveBeenCalledOnce()

    view.rerender(
      <FeedbackModal isOpen setIsOpen={vi.fn()} orderId="order-2" businessId="business-1" />,
    )
    expect(screen.queryByRole("textbox")).toBeNull()
    resolvePost?.()
  })
})
