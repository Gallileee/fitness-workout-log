// src/lib/workoutSummary.js
// What a workout was like next to the ones before it, said right after it is saved.
// Pure functions, tested with Vitest.
import { exerciseSessions } from "./exerciseHistory.js"
import { goalFor, isReached } from "./goals.js"
import { SAME_WEIGHT, bestLifts, standingRecords } from "./records.js"
import { groupExercises, setCount } from "./setLog.js"
import { parseLocalDate, workoutVolume } from "./stats.js"
import { isTimed } from "./timed.js"
import { workingEntries } from "./warmups.js"

const keyOf = (name) => String(name ?? "").trim().toLowerCase()
const SAME = 0.005 // half a percent: weights are rounded to 0.1 kg

// How strong the best set was, by the same formula as the 1RM estimate, but without its limit of repetitions: only two
// workouts of one exercise are compared. Repetitions where there is no weight. The weight isn't compared with none.
// Nor is a time with repetitions.
function strength(entries) {
  const all = workingEntries(entries).filter((ex) => Number(ex.sets) >= 1 && Number(ex.reps) >= 1)
  const timed = all.length > 0 && all.every(isTimed)
  const sets = all.filter((ex) => isTimed(ex) === timed)
  const weighted = sets.filter((ex) => Number(ex.weight) > 0)
  if (weighted.length) return { timed, weighted: true, value: Math.max(...weighted.map((ex) => ex.weight * (Number(ex.reps) === 1 ? 1 : 1 + ex.reps / 30))) }
  if (!sets.length) return null
  const help = Math.max(...sets.map((ex) => Number(ex.weight) || 0)) // the least, as less than nothing (lib/assisted.js)
  const best = sets.filter((ex) => (Number(ex.weight) || 0) === help)
  return { timed, weighted: false, help, value: Math.max(...best.map((ex) => Number(ex.reps))) }
}

function compare(now, before) {
  if (!now || !before || now.weighted !== before.weighted || now.timed !== before.timed) return null
  if (Math.abs((now.help ?? 0) - (before.help ?? 0)) > SAME_WEIGHT) return now.help > before.help ? "up" : "down"
  const change = now.value / before.value - 1
  return change > SAME ? "up" : change < -SAME ? "down" : "same"
}

// workout: { id, date, type, exercises }. log: the other workouts; those after its date don't count. goals: loadGoals().
// Returns { sets, volume, previous: { date, volume } | null, lifts }. previous: the last workout of the same type.
// lifts: [{ name, entries, before: { date, entries } | null, change, record: { kind, was } | null, goal }] for the exercises with
// working sets. change: "up" | "same" | "down", or null when there is nothing to compare. was: the record until now (kg).
// goal: the goal this workout reached, if it is the first one that did.
export function summarizeWorkout(workout, log, goals) {
  const earlier = (log || []).filter((w) => w.id !== workout.id && parseLocalDate(w.date) && w.date <= workout.date)
  const records = standingRecords([workout, ...earlier]).get(workout.id)

  const byName = new Map() // an exercise done twice in the workout is one
  for (const group of groupExercises(workout.exercises)) {
    const known = byName.get(keyOf(group.name)) ?? { name: group.name, entries: [], kinds: [] }
    known.entries.push(...group.entries)
    known.kinds.push(...group.entries.map((_, i) => records?.get(group.start + i)))
    byName.set(keyOf(group.name), known)
  }

  const lifts = [...byName.values()]
    .filter(({ entries }) => workingEntries(entries).length)
    .map(({ name, entries, kinds }) => {
      const sessions = exerciseSessions(earlier, name)
      const last = sessions.find((s) => workingEntries(s.entries).length) ?? null
      const kind = kinds.includes("weight") ? "weight" : kinds.includes("e1rm") ? "e1rm" : null
      const goal = goalFor(goals, name)
      return {
        name,
        entries,
        before: last && { date: last.date, entries: last.entries },
        change: last ? compare(strength(entries), strength(last.entries)) : null,
        record: kind && { kind, was: bestLifts(earlier, name)[kind] },
        goal: goal && isReached([{ date: workout.date, entries }], goal) && !isReached(sessions, goal) ? goal : null,
      }
    })

  const same = earlier.filter((w) => w.type === workout.type && workoutVolume(w) > 0)
  const last = same.reduce((newest, w) => (newest && newest.date >= w.date ? newest : w), null)
  return {
    sets: setCount(workingEntries(workout.exercises ?? [])),
    volume: workoutVolume(workout),
    previous: last && { date: last.date, volume: workoutVolume(last) },
    lifts,
  }
}
