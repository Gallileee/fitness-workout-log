// src/lib/effort.js
// How hard a set was: the repetitions left in reserve. An entry keeps it as `rpe` (10 minus the reserve), the way
// Strong and Hevy write it: 10 is nothing left, 8 is two more. Without `rpe` nobody said.
// Pure functions, tested with Vitest.
import { t } from "./i18n.js"

export const RESERVES = [0, 1, 2, 3, 4] // the last one is "4 or more"

const isRpe = (value) => typeof value === "number" && value >= 1 && value <= 10 && Number.isInteger(value * 2)

// The field for an entry, or nothing: { rpe } | {}.
export const effortField = (rpe) => (isRpe(rpe) ? { rpe } : {})

// "8,5" from a file -> 8.5; null when it isn't one, undefined when there is none.
export function parseRpe(text) {
  const value = String(text ?? "").trim().replace(",", ".")
  if (value === "") return undefined
  return /^\d+(\.\d+)?$/.test(value) && isRpe(Number(value)) ? Number(value) : null
}

export const rpeOf = (reserve) => 10 - reserve

// 0 to 4, also 1.5; null when nobody said.
export const reserveOf = (entry) => (isRpe(entry?.rpe) ? Math.min(RESERVES.at(-1), 10 - entry.rpe) : null)

// "2", "1–2", "4+"
export function reserveLabel(reserve) {
  if (reserve >= RESERVES.at(-1)) return `${RESERVES.at(-1)}+`
  return Number.isInteger(reserve) ? String(reserve) : `${Math.floor(reserve)}–${Math.ceil(reserve)}`
}

// "v rezervě 2", "na doraz"
export const inReserve = (reserve) => (reserve === 0 ? t("na doraz") : t("v rezervě {reps}", { reps: reserveLabel(reserve) }))

// Of the last working set that has one, or "".
export function reserveText(entries) {
  const reserve = reserveOf(entries.findLast((ex) => Number(ex?.sets) >= 1 && reserveOf(ex) !== null))
  return reserve === null ? "" : inReserve(reserve)
}
