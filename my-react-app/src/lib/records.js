// src/lib/records.js
// Where personal records happened, and what it takes to beat them. Two kinds, like the
// records table: the heaviest weight ("weight") and the best estimated one-rep max ("e1rm").
// Pure functions, tested with Vitest.
import { isTimed } from "./timed.js"
import { isWarmup } from "./warmups.js"
import { estimateOneRepMax, parseLocalDate } from "./stats.js"
import { t } from "./i18n.js"

// The form shows weights rounded to 0.1 kg or lb, so last time's 61.25 kg is saved again as 61.3 kg.
// Weights this close (kg) are the same one, and only more repetitions with it can be a record.
export const SAME_WEIGHT = 0.06
const isHeavier = (weight, than) => weight - than > SAME_WEIGHT

// Whether a lift's estimate beats the estimate `e1rm`, which was made with `weight`.
function isBetterEstimate(lift, { e1rm, weight }) {
  if (lift.e1rm === null) return false
  const same = Math.abs(lift.weight - weight) <= SAME_WEIGHT
  return (same ? estimateOneRepMax(weight, lift.reps) : lift.e1rm) > e1rm
}

const keyOf = (name) => String(name ?? "").trim().toLowerCase()

// Null for what can't be a record: no weight, or a warm-up.
function marks(entry) {
  if (isWarmup(entry)) return null
  const weight = Number(entry?.weight)
  if (!(Number.isFinite(weight) && weight > 0)) return null
  return { weight, reps: entry.reps, e1rm: isTimed(entry) ? null : estimateOneRepMax(weight, entry.reps) }
}

// The best of one exercise so far: { weight, e1rm, e1rmWeight } (e1rm null when no set allows an
// estimate, e1rmWeight the weight it was made with), or null when it was never done with a weight. onOrBefore: ignore workouts after this date.
export function bestLifts(workouts, exerciseName, { onOrBefore } = {}) {
  const key = keyOf(exerciseName)
  if (!key) return null
  const limit = parseLocalDate(onOrBefore) ? onOrBefore : null
  let best = null
  for (const w of workouts || []) {
    if (!parseLocalDate(w?.date) || (limit && w.date > limit)) continue
    for (const ex of w.exercises || []) {
      const lift = keyOf(ex?.name) === key ? marks(ex) : null
      if (!lift) continue
      best ??= { weight: 0, e1rm: null, e1rmWeight: null }
      best.weight = Math.max(best.weight, lift.weight)
      if (lift.e1rm !== null && lift.e1rm > (best.e1rm ?? 0)) Object.assign(best, { e1rm: lift.e1rm, e1rmWeight: lift.weight })
    }
  }
  return best
}

// "weight", "e1rm" or null: what `entry` ({ weight, reps }) beats. A heavier weight counts first.
export function beats(entry, best) {
  const lift = marks(entry)
  if (!lift || !best) return null
  if (isHeavier(lift.weight, best.weight)) return "weight"
  return best.e1rm !== null && isBetterEstimate(lift, { e1rm: best.e1rm, weight: best.e1rmWeight }) ? "e1rm" : null
}

// The entries that hold a record now: Map of workout id -> Map of the entry's position -> "weight" |
// "e1rm" ("weight" when it holds both). Only a record that beat an earlier day's lift counts, so an
// exercise done for the first time has none. A tie stays with the earlier day.
export function standingRecords(workouts) {
  const byDate = (workouts || []).filter((w) => parseLocalDate(w?.date)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const holders = new Map()
  for (const { id, date, exercises } of byDate) {
    ;(exercises || []).forEach((ex, index) => {
      const key = keyOf(ex?.name)
      const lift = key ? marks(ex) : null
      if (!lift) return
      const held = holders.get(key) ?? {}
      for (const kind of ["weight", "e1rm"]) {
        const old = held[kind]
        if (lift[kind] === null) continue
        if (old && !(kind === "weight" ? isHeavier(lift.weight, old.weight) : isBetterEstimate(lift, old))) continue
        held[kind] = { weight: lift.weight, e1rm: lift.e1rm, id, index, date, beaten: Boolean(old) && (old.beaten || old.date < date) }
      }
      holders.set(key, held)
    })
  }

  const result = new Map()
  for (const held of holders.values()) {
    // "weight" last, so it wins when one entry holds both.
    for (const kind of ["e1rm", "weight"]) {
      const holder = held[kind]
      if (!holder?.beaten) continue
      if (!result.has(holder.id)) result.set(holder.id, new Map())
      result.get(holder.id).set(holder.index, kind)
    }
  }
  return result
}

// The record held by any entry of an exercise (groupExercises in lib/setLog.js), a weight before an estimate.
export const groupRecord = (kinds, group) => topRecord(group.entries.map((_, i) => kinds?.get(group.start + i)))

export const topRecord = (held) => (held.includes("weight") ? "weight" : held.find(Boolean))

export const recordLabel = (kind) => (kind === "weight" ? t("Rekord") : t("Rekord 1RM"))
