// src/lib/weeklyPlan.js
// The weekly plan: seven days, Monday first, each with a workout type or "off".
// Kept out of the component file so React Fast Refresh can treat WeeklyPlan.jsx
// as a component-only module, and so these pure helpers can be tested with `node --test`.
import { WORKOUT_TYPES } from "./workoutTypes.js"
import { getLanguage, msg, t } from "./i18n.js"

export const DAY_NAMES = [msg("Pondělí"), msg("Úterý"), msg("Středa"), msg("Čtvrtek"), msg("Pátek"), msg("Sobota"), msg("Neděle")]

// "Po", "Mon", from a name in DAY_NAMES.
export const shortDayName = (day) => t(day).slice(0, getLanguage() === "en" ? 3 : 2)

export const PLAN_TYPES = ["off", ...WORKOUT_TYPES.map((t) => t.value)]

const DEFAULT_TYPES = ["push", "pull", "legs", "off", "push", "pull", "off"]

export function createDefaultWeeklyPlan() {
  return planFromTypes(DEFAULT_TYPES)
}

function planFromTypes(types) {
  return DAY_NAMES.map((day, i) => ({ day, type: types[i] }))
}

// A plan in a few words, for the adherence chart: the training days with their type,
// "Po Push · Út Pull · St Legs", or "jen volno" for a week without training.
export function planSummary(plan) {
  const days = normalizeWeeklyPlan(plan)
    .map((d) => (d.type === "off" ? null : `${shortDayName(d.day)} ${WORKOUT_TYPES.find((t) => t.value === d.type)?.label ?? d.type}`))
    .filter(Boolean)
  return days.length ? days.join(" · ") : t("jen volno")
}

// Only the types are stored (`weekly_plans.days`, a JSON array of 7 strings).
// Day names are UI labels (Czech ones, translated where they are shown), so renaming them never needs a migration.
export function planToDays(plan) {
  return normalizeWeeklyPlan(plan).map((d) => d.type)
}

// Accepts what the database returns (an array of type strings) or a plan in
// the UI shape ([{ day, type }]). Anything malformed falls back to the default
// for that day, so a bad row can never break the plan UI.
export function normalizeWeeklyPlan(value) {
  const items = Array.isArray(value) ? value : []
  return planFromTypes(
    DEFAULT_TYPES.map((fallback, i) => {
      const item = items[i]
      const type = typeof item === "string" ? item : item?.type
      return PLAN_TYPES.includes(type) ? type : fallback
    })
  )
}
