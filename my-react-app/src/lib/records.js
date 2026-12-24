// src/lib/records.js
// Where personal records happened, and what it takes to beat them. Two kinds, like the
// records table: the heaviest weight ("weight") and the best estimated one-rep max ("e1rm").
// Pure functions, tested with Vitest.
import { estimateOneRepMax, parseLocalDate } from "./stats.js"

// How much more (kg) counts as more. The form shows weights rounded to 0.1 kg or lb, so last time's
// 61.25 kg is saved again as 61.3 kg, and that isn't a record.
const MARGIN = { weight: 0.06, e1rm: 0.2 }
const isMore = (kind, value, than) => value - than > MARGIN[kind]

const keyOf = (name) => String(name ?? "").trim().toLowerCase()

function marks(entry) {
  const weight = Number(entry?.weight)
  if (!(Number.isFinite(weight) && weight > 0)) return null
  return { weight, e1rm: estimateOneRepMax(weight, entry.reps) }
}

// The best of one exercise so far: { weight, e1rm } (e1rm null when no set allows an estimate),
// or null when it was never done with a weight. onOrBefore: ignore workouts after this date.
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
      best = {
        weight: Math.max(lift.weight, best?.weight ?? 0),
        e1rm: lift.e1rm === null ? (best?.e1rm ?? null) : Math.max(lift.e1rm, best?.e1rm ?? 0),
      }
    }
  }
  return best
}

// "weight", "e1rm" or null: what `entry` ({ weight, reps }) beats. A heavier weight counts first.
export function beats(entry, best) {
  const lift = marks(entry)
  if (!lift || !best) return null
  if (isMore("weight", lift.weight, best.weight)) return "weight"
  return lift.e1rm !== null && best.e1rm !== null && isMore("e1rm", lift.e1rm, best.e1rm) ? "e1rm" : null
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
        if (lift[kind] === null || (old && !isMore(kind, lift[kind], old.value))) continue
        held[kind] = { value: lift[kind], id, index, date, beaten: Boolean(old) && (old.beaten || old.date < date) }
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

export const recordLabel = (kind) => (kind === "weight" ? "Rekord" : "Rekord 1RM")
