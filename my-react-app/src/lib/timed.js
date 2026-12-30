// src/lib/timed.js
// Sets held for a time (a plank) instead of repeated. An entry has `timed: true` then, and its `reps` are seconds.
// So comparing two workouts works by itself, as more is better in both; what multiplies repetitions by a weight
// (volume, the 1RM estimate) has to leave timed sets out. Pure functions, tested with Vitest.
import { t } from "./i18n.js"

export const MAX_SECONDS = 3600
export const TIME_STEP = 5

export const isTimed = (ex) => ex?.timed === true

// The field for an entry made from `ex`, or nothing: { timed: true } | {}.
export const timedField = (ex) => (isTimed(ex) ? { timed: true } : {})

// "45 s", "1:30"
export function timeText(seconds) {
  const n = Math.max(0, Math.trunc(Number(seconds)) || 0)
  return n < 60 ? t("{n} s", { n }) : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`
}

// The repetitions of a set, or its time.
export const repsText = (set) => (isTimed(set) ? timeText(set.reps) : String(set.reps))

// Exercises that are held or carried, by their name. Only to start with: the form has a box for it.
const HELD = /\bplank|\bhold\b|\bwall[- ]?sit|\bl[- ]?sit\b|\b(dead|active|passive|bar) hang\b|\bcarry\b|\bcarries\b|\bfarmer|\bwalk\b|výdrž|\bprkno/i
export const isHeld = (name) => HELD.test(String(name ?? ""))
