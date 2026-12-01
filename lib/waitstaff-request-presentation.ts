export const MENU_RESOLVED_PRESENTATION_MS = 5_000

export type MenuWaitstaffDisplayState =
  | "idle"
  | "recovering"
  | "pending"
  | "acknowledged"
  | "resolved"
  | "missed"
  | "error"
  | "expired"

type Translate = (key: string, values?: Record<string, string | number>) => string

export function resolveMenuWaitstaffDisplayState({
  status,
  isRecovering,
  hasError,
  expiredSession,
  resolvedPresentationComplete,
}: {
  status: "pending" | "acknowledged" | "resolved" | "missed" | null
  isRecovering: boolean
  hasError: boolean
  expiredSession: boolean
  resolvedPresentationComplete: boolean
}): MenuWaitstaffDisplayState {
  if (expiredSession) return "expired"
  if (isRecovering) return "recovering"
  if (hasError && !status) return "error"
  if (status === "resolved" && resolvedPresentationComplete) return "idle"
  return status || "idle"
}

export function getMenuWaitstaffCopy(
  t: Translate,
  state: MenuWaitstaffDisplayState,
  acknowledgedByName?: string | null,
  servicePointLabel?: string | null,
) {
  const staffName = String(acknowledgedByName || "").trim()
  const locationLabel = String(servicePointLabel || "").trim()

  switch (state) {
    case "recovering":
      return {
        title: t("waitstaff.checking"),
        message: t("waitstaff.pleaseWait"),
        action: null,
      }
    case "pending":
      return {
        title: t("waitstaff.requested"),
        message: t("waitstaff.requestedDescription"),
        action: null,
      }
    case "acknowledged":
      return {
        title: t("waitstaff.acknowledged"),
        message: staffName
          ? t("waitstaff.acknowledgedBy", { name: staffName })
          : t("waitstaff.acknowledgedGeneric"),
        action: null,
      }
    case "resolved":
      return {
        title: t("waitstaff.completed"),
        message: t("waitstaff.completedDescription"),
        action: null,
      }
    case "missed":
      return {
        title: t("waitstaff.expired"),
        message: t("waitstaff.requestExpiredDescription"),
        action: t("common.retry"),
      }
    case "error":
      return {
        title: t("waitstaff.notSent"),
        message: t("waitstaff.notSentDescription"),
        action: t("common.retry"),
      }
    case "expired":
      return {
        title: t("waitstaff.sessionExpired"),
        message: t("waitstaff.sessionExpiredDescription"),
        action: t("waitstaff.scanQr"),
      }
    default:
      return {
        title: t("waitstaff.requestWaitstaff"),
        message: locationLabel
          ? t("waitstaff.requestAt", { servicePoint: locationLabel })
          : t("waitstaff.requestHere"),
        action: t("waitstaff.requestWaitstaff"),
      }
  }
}
