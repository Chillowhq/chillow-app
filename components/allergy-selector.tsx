"use client"

import { useEffect, useState } from "react"
import { X, AlertCircle } from "lucide-react"
import { useCartStore } from "@/store/cart-store"
import { useGuestTranslation } from "@/components/providers/guest-language-provider"

const COMMON_ALLERGIES = [
  { value: "Peanuts", labelKey: "allergens.peanuts" },
  { value: "Tree Nuts", labelKey: "allergens.treeNuts" },
  { value: "Dairy", labelKey: "allergens.dairy" },
  { value: "Eggs", labelKey: "allergens.eggs" },
  { value: "Shellfish", labelKey: "allergens.shellfish" },
  { value: "Fish", labelKey: "allergens.fish" },
  { value: "Soy", labelKey: "allergens.soy" },
  { value: "Wheat/Gluten", labelKey: "allergens.wheatGluten" },
  { value: "Sesame", labelKey: "allergens.sesame" },
] as const
const MAX_SPECIAL_NOTE_CHARACTERS = 150
export const OTHER_ALLERGY_OPTION = "Other allergy"

function limitToCharacterCount(value: string) {
  return value.slice(0, MAX_SPECIAL_NOTE_CHARACTERS)
}

export default function AllergySelector() {
  const { t } = useGuestTranslation()
  const { allergies, specialNotes, setAllergies, setSpecialNotes } = useCartStore()
  const [isExpanded, setIsExpanded] = useState(false)
  const hasOtherAllergy = allergies.includes(OTHER_ALLERGY_OPTION)
  const specialNotesCharacterCount = specialNotes.length

  useEffect(() => {
    const limitedNotes = limitToCharacterCount(specialNotes)
    if (limitedNotes !== specialNotes) {
      setSpecialNotes(limitedNotes)
    }
  }, [setSpecialNotes, specialNotes])

  const toggleAllergy = (allergy: string) => {
    if (allergies.includes(allergy)) {
      setAllergies(allergies.filter((a) => a !== allergy))
    } else {
      setAllergies([...allergies, allergy])
    }
  }

  return (
    <div className="bg-card rounded-xl p-6 border border-border">
      <button onClick={() => setIsExpanded(!isExpanded)} className="w-full flex items-center justify-between mb-4">
        <div className="flex flex-col items-start gap-1">
          <span className="text-xs text-muted-foreground/60 font-normal uppercase tracking-wide">{t("orderOptions.optional")}</span>
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-[var(--brand-primary,var(--color-primary))]" />
            <h3 className="font-semibold text-foreground">{t("orderOptions.specialInstructions")}</h3>
          </div>
        </div>
        <span className="text-sm text-muted-foreground">
          {isExpanded ? t("orderOptions.hide") : allergies.length > 0 ? t("orderOptions.selected", { count: allergies.length }) : t("orderOptions.add")}
        </span>
      </button>

      {isExpanded && (
        <div className="space-y-4 animate-in fade-in duration-300">
          {/* Allergy Selection */}
          <div>
            <p className="text-sm text-muted-foreground mb-3">{t("orderOptions.allergiesPrompt")}</p>
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGIES.map((allergy) => (
                <button
                  key={allergy.value}
                  onClick={() => toggleAllergy(allergy.value)}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-200 border ${
                    allergies.includes(allergy.value)
                      ? "bg-[var(--brand-primary,var(--color-primary))] text-white shadow-md"
                      : "bg-background text-foreground hover:bg-secondary border-border"
                  }`}
                >
                  {allergies.includes(allergy.value) && <X className="w-3 h-3 inline mr-1" />}
                  {t(allergy.labelKey)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => toggleAllergy(OTHER_ALLERGY_OPTION)}
                aria-pressed={hasOtherAllergy}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-200 border ${
                  hasOtherAllergy
                    ? "bg-[var(--brand-primary,var(--color-primary))] text-white shadow-md"
                    : "bg-background text-foreground hover:bg-secondary border-border"
                }`}
              >
                {hasOtherAllergy && <X className="w-3 h-3 inline mr-1" />}
                {t("orderOptions.otherAllergy")}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="special-notes" className="text-sm text-muted-foreground block mb-2">
              {t("orderOptions.sharedNotesLabel")}
            </label>
            <textarea
              id="special-notes"
              value={specialNotes}
              onChange={(e) => setSpecialNotes(limitToCharacterCount(e.target.value))}
              maxLength={MAX_SPECIAL_NOTE_CHARACTERS}
              required={hasOtherAllergy}
              aria-invalid={hasOtherAllergy && !specialNotes.trim()}
              aria-describedby="special-notes-validation special-notes-character-limit"
              placeholder={t("orderOptions.sharedNotesPlaceholder")}
              rows={3}
              className="w-full px-4 py-3 rounded-lg bg-secondary text-foreground placeholder-muted-foreground border border-border focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all duration-200 resize-none"
            />
            {hasOtherAllergy && !specialNotes.trim() && (
              <p id="special-notes-validation" className="mt-1 text-xs text-destructive" role="alert">
                {t("orderOptions.otherAllergyRequired")}
              </p>
            )}
            <p
              id="special-notes-character-limit"
              className={`mt-2 text-right text-xs ${specialNotesCharacterCount === MAX_SPECIAL_NOTE_CHARACTERS ? "text-[var(--brand-primary,var(--color-primary))]" : "text-muted-foreground"}`}
              aria-live="polite"
            >
              {t("orderOptions.charactersUsed", { count: specialNotesCharacterCount, max: MAX_SPECIAL_NOTE_CHARACTERS })}
            </p>
          </div>

          {/* Summary */}
          {(allergies.length > 0 || specialNotes) && (
            <div className="p-3 bg-primary/5 rounded-lg border border-primary/20">
              <p className="text-xs text-muted-foreground mb-1">{t("orderOptions.preferencesShared")}</p>
              {allergies.length > 0 && (
                <p className="text-sm text-foreground">
                  <strong>{t("orderOptions.allergies")}</strong>{" "}
                  {allergies.map((allergy) => {
                    const definition = COMMON_ALLERGIES.find((option) => option.value === allergy)
                    return definition ? t(definition.labelKey) : allergy
                  }).join(", ")}
                </p>
              )}
              {specialNotes && (
                <p className="text-sm text-foreground mt-1">
                  <strong>{t("orderOptions.notes")}</strong> {specialNotes}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
