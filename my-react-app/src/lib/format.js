// src/lib/format.js
import { parseLocalDate } from "./stats.js"
import { t } from "./i18n.js"

// Creating a formatter is most of what toLocaleString() costs, and the chart formats a date for every
// workout, so each kind is made once. There are only as many as the app has formats.
const numberFormats = new Map()

// 1234.5 -> "1 234,5" with 1 decimal at most in "cs-CZ". locale undefined: the browser's.
export function formatNumber(value, decimals, locale) {
  const key = `${locale} ${decimals}`
  let format = numberFormats.get(key)
  if (!format) numberFormats.set(key, (format = new Intl.NumberFormat(locale, { maximumFractionDigits: decimals })))
  return format.format(value)
}

// In UTC, and given UTC midnight below: one kept for the local time zone would show another day once
// the zone changes (a flight) while the app is open.
const dayFormat = (options) => new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", timeZone: "UTC", ...options })
const SHORT_DATE = dayFormat()
const WORKOUT_DATE = dayFormat({ weekday: "short" })
const WORKOUT_DATE_YEAR = dayFormat({ weekday: "short", year: "numeric" })

const asUtcDay = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())

// "2026-10-26" -> "26. 10."
export const formatShortDate = (iso) => SHORT_DATE.format(asUtcDay(parseLocalDate(iso)))

// "2026-10-26" -> "po 26. 10." (Czech short weekday, day and month).
// Falls back to the raw value when it isn't a valid date.
export function formatWorkoutDate(value, { withYear = false } = {}) {
  const date = parseLocalDate(value)
  if (!date) return value || t("Bez data")
  return (withYear ? WORKOUT_DATE_YEAR : WORKOUT_DATE).format(asUtcDay(date))
}

// 1 trénink, 2 tréninky, 5 tréninků.
export function workoutsWord(n) {
  if (n === 1) return t("trénink")
  if (n >= 2 && n <= 4) return t("tréninky")
  return t("tréninků")
}
