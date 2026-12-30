// src/lib/format.js
import { parseLocalDate } from "./stats.js"
import { toIsoDate } from "./adherence.js"
import { getLocale, plural, t } from "./i18n.js"

// Creating a formatter is most of what toLocaleString() costs, and the chart formats a date for every
// workout, so each kind is made once. There are only as many as the app has formats.
const numberFormats = new Map()

// 1234.5 -> "1 234,5" with 1 decimal at most, or "1,234.5" in English.
export function formatNumber(value, decimals, locale = getLocale()) {
  const key = `${locale} ${decimals}`
  let format = numberFormats.get(key)
  if (!format) numberFormats.set(key, (format = new Intl.NumberFormat(locale, { maximumFractionDigits: decimals })))
  return format.format(value)
}

// In UTC, and given UTC midnight below: one kept for the local time zone would show another day once
// the zone changes (a flight) while the app is open.
const dateFormats = new Map()
function dayFormat(kind, options) {
  const locale = getLocale()
  const key = `${locale} ${kind}`
  let format = dateFormats.get(key)
  if (!format) {
    const month = locale === "cs-CZ" ? "numeric" : "short" // "26. 10." is clear in Czech, "26/10" isn't everywhere in English
    dateFormats.set(key, (format = new Intl.DateTimeFormat(locale, { day: "numeric", month, timeZone: "UTC", ...options })))
  }
  return format
}

const asUtcDay = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())

// "2026-10-26" -> "26. 10.", "26 Oct"
export const formatShortDate = (iso) => dayFormat("short").format(asUtcDay(parseLocalDate(iso)))

// "26. 10. 2026", "26 Oct 2026"
export const formatDate = (iso) => dayFormat("date", { year: "numeric" }).format(asUtcDay(parseLocalDate(iso)))

// The two apart, for a narrow column: { day: "26.", month: "10." }, { day: "26", month: "Oct" }.
export function dayAndMonth(iso) {
  const parts = dayFormat("short").formatToParts(asUtcDay(parseLocalDate(iso)))
  const dot = getLocale() === "cs-CZ" ? "." : ""
  const [day, month] = ["day", "month"].map((type) => parts.find((part) => part.type === type).value + dot)
  return { day, month }
}

// "říj", "Oct"
export const monthName = (iso) => dayFormat("month", { day: undefined, month: "short" }).format(asUtcDay(parseLocalDate(iso)))

// "2026-10-26" -> "po 26. 10.", "Mon 26 Oct". Falls back to the raw value when it isn't a valid date.
export function formatWorkoutDate(value, { withYear = false } = {}) {
  const date = parseLocalDate(value)
  if (!date) return value || t("Bez data")
  const format = withYear ? dayFormat("year", { weekday: "short", year: "numeric" }) : dayFormat("weekday", { weekday: "short" })
  return format.format(asUtcDay(date)).replace(",", "")
}

// "1. 12. 14:05", "1 Dec 14:05": a moment, in local time.
export const formatDayTime = (at) =>
  `${formatShortDate(toIsoDate(at))} ${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`

export const workoutCount = (n) => plural(n, "{n} trénink", "{n} tréninky", "{n} tréninků")
