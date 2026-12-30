// src/lib/exerciseHistory.js
// Everything done of one exercise: its sessions and its best sets. The name is matched in any letters,
// like personal records. Pure functions, tested with Vitest.
import { SAME_WEIGHT, topRecord } from "./records.js"
import { parseLocalDate } from "./stats.js"
import { isTimed, timedField } from "./timed.js"
import { workingEntries } from "./warmups.js"

const keyOf = (name) => String(name ?? "").trim().toLowerCase()
const dayOf = (date) => (parseLocalDate(date) ? date : "")

// The workouts with the exercise, newest first: [{ id, date, type, entries, record }]. entries: all of its
// entries in that workout, warm-ups too. record: "weight" | "e1rm" when one of them holds a record
// (records: standingRecords in lib/records.js). A workout without a valid date goes last.
export function exerciseSessions(workouts, exerciseName, records) {
  const key = keyOf(exerciseName)
  if (!key) return []
  const sessions = []
  for (const { id, date, type, exercises } of workouts || []) {
    const entries = []
    const kinds = []
    ;(exercises || []).forEach((ex, index) => {
      if (keyOf(ex?.name) !== key) return
      entries.push(ex)
      kinds.push(records?.get(id)?.get(index))
    })
    if (entries.length) sessions.push({ id, date, type, entries, record: topRecord(kinds) })
  }
  return sessions.sort((a, b) => (dayOf(a.date) < dayOf(b.date) ? 1 : dayOf(a.date) > dayOf(b.date) ? -1 : 0))
}

// The sets no other set beats: [{ reps, weight, date }], heaviest first. A set is left out when another had at
// least as many repetitions with at least the same weight. A tie stays with the earlier day. Timed sets are
// compared only with each other and come last.
export const bestSets = (sessions) => [...bestOf(sessions, false), ...bestOf(sessions, true)]

function bestOf(sessions, timed) {
  const heaviest = new Map() // repetitions -> the heaviest set with exactly that many
  for (const { date, entries } of [...sessions].reverse()) {
    for (const ex of workingEntries(entries)) {
      if (isTimed(ex) !== timed) continue
      const reps = Number(ex.reps)
      const weight = Math.max(0, Number(ex.weight) || 0)
      if (!(Number(ex.sets) >= 1 && Number.isInteger(reps) && reps >= 1)) continue
      const held = heaviest.get(reps)
      if (!held || weight - held.weight > SAME_WEIGHT) heaviest.set(reps, { reps, weight, date, ...timedField(ex) })
    }
  }
  // From the most repetitions down, only a heavier weight is worth a row.
  const best = []
  for (const set of [...heaviest.values()].sort((a, b) => b.reps - a.reps)) {
    if (!best.length || set.weight - best[0].weight > SAME_WEIGHT) best.unshift(set)
  }
  return best
}
