// src/lib/exerciseFields.js
// What can be typed for an exercise in the workout form, and what to say when it can't be saved.
import { setCount } from "./setLog.js"
import { MAX_SECONDS } from "./timed.js"
import { setsIn } from "./warmups.js"
import { t } from "./i18n.js"

const MAX_SETS_REPS = 100
const MAX_WEIGHT = 1000
// An imported exercise with more sets than this gets no button for each of them.
export const MAX_SET_BUTTONS = 50
export const SET_LIMITS = { sets: MAX_SET_BUTTONS, reps: MAX_SETS_REPS, seconds: MAX_SECONDS, weight: MAX_WEIGHT }

// Damaged entries without a number of sets have none to show, and changing the others would drop them.
export const hasSetButtons = (entries) => entries.every((ex) => setsIn(ex) >= 1) && setCount(entries) <= MAX_SET_BUTTONS

const isWholeNumberInRange = (value, min, max) => {
  const n = Number(value)
  return value !== "" && Number.isInteger(n) && n >= min && n <= max
}

export const repsError = () => t("Opakování musí být celé číslo od 1 do {max}.", { max: MAX_SETS_REPS })
export const secondsError = () => t("Čas musí být celé číslo od 1 do {max} sekund.", { max: MAX_SECONDS })
export const weightError = (unit) => t("Váha musí být číslo od 0 do {max} {unit} (0 = vlastní váha).", { max: MAX_WEIGHT, unit })

// Whether a message is about a set, not about the date or a missing exercise.
export const isSetError = (message, unit) => [repsError(), secondsError(), weightError(unit)].includes(message)

// Returns an error message for the "add exercise" fields, or "" when they are valid.
// The inputs' min/step attributes aren't enforced, because "Přidat cvik" isn't a submit button.
export function exerciseError({ name, sets, reps, timed, weight, unit }) {
  if (!name) return t("Vyber nebo zadej název cviku.")
  if (!isWholeNumberInRange(sets, 1, MAX_SETS_REPS)) return t("Série musí být celé číslo od 1 do {max}.", { max: MAX_SETS_REPS })
  if (timed && !isWholeNumberInRange(reps, 1, MAX_SECONDS)) return secondsError()
  if (!timed && !isWholeNumberInRange(reps, 1, MAX_SETS_REPS)) return repsError()
  const w = Number(weight)
  if (weight === "" || !Number.isFinite(w) || w < 0 || w > MAX_WEIGHT) {
    return weightError(unit)
  }
  return ""
}
