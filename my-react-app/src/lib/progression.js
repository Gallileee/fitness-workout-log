// src/lib/progression.js
// Progressive overload suggestion using double progression: keep the weight
// and add a rep each session until the top of the rep range, then add the
// smallest weight step and go back to the bottom of the range.
// Pure functions, tested with Vitest.
import { MAX_SECONDS, TIME_STEP, isTimed } from "./timed.js"
import { fromDisplayWeight, toDisplayWeight } from "./preferences.js"

// Smallest common weight step in the display unit (a pair of the lightest plates).
export const WEIGHT_STEP = { metric: 2.5, imperial: 5 }

// "6-10" -> [6, 10]. Invalid values fall back to 6–10.
export function parseRepRange(value) {
  const match = /^(\d+)-(\d+)$/.exec(String(value || ""))
  const [min, max] = match ? [Number(match[1]), Number(match[2])] : [6, 10]
  return min >= 1 && max >= min ? [min, max] : [6, 10]
}

// The next weight step strictly above `weight`, so odd weights snap to the plate
// grid: 87.5 -> 90, 83 -> 85, and 181.9 lb -> 185 lb.
function nextStep(weight, step) {
  return (Math.floor(weight / step + 1e-9) + 1) * step
}

const EASY = 3 // repetitions left

// The repetitions that would be left with another weight, by the same formula as the 1RM estimate (Epley).
const reserveWith = (weight, last) => 30 * ((last.weight / weight) * (1 + (last.reps + last.reserve) / 30) - 1) - last.reps

// last: { sets, reps, weight, lighter } from the last session (weight in kg): workingSets in lib/setLog.js.
// lighter: how many of the sets were done with a little less than `weight`.
// Returns { sets, reps, weight (kg), reason } or null when there is nothing to build on.
// reason: "reps"       same weight, one more rep
//         "weight"     top of the range reached: heavier, back to the bottom of the range
//         "sets"       top of the range reached, but not by every set with this weight: all of them first
//         "bodyweight" no weight logged: one more rep
//         "easy"       at least 3 repetitions were left (last.reserve, lib/effort.js), enough for more weight already
//         "time"       a timed set (lib/timed.js): a few seconds more
//         "help"       the same with help (lib/assisted.js): less of it, back to the bottom of the range
//         "limit"      nothing was left: the same again, before asking for more
export function suggestProgression(last, { repRange = "6-10", units = "metric" } = {}) {
  const sets = Math.trunc(Number(last?.sets))
  const reps = Math.trunc(Number(last?.reps))
  const weight = Number(last?.weight) || 0
  if (!(sets >= 1) || !(reps >= 1) ) return null

  if (isTimed(last)) return reps + TIME_STEP > MAX_SECONDS ? null : { sets, reps: reps + TIME_STEP, weight, timed: true, reason: "time" }

  const [min, max] = parseRepRange(repRange)
  const { reserve } = last
  const step = WEIGHT_STEP[units] ?? WEIGHT_STEP.metric
  const heavier = fromDisplayWeight(nextStep(toDisplayWeight(weight, units), step), units)
  if (reserve === 0 && (weight === 0 || reps < max)) return { sets, reps, weight, reason: "limit" }
  if (reserve >= EASY && weight > 0 && reps >= min && reps < max && !(last.lighter > 0) && reserveWith(heavier, last) >= 1) {
    return { sets, reps, weight: heavier, reason: "easy" }
  }
  if (weight === 0) return { sets, reps: reps + 1, weight: 0, reason: "bodyweight" }
  if (reps < max) return { sets, reps: reps + 1, weight, reason: "reps" }

  if (last.lighter > 0) return { sets, reps: max, weight, reason: "sets" }

  if (weight < 0) return { sets, reps: min, weight: heavier || 0, reason: "help" }
  return { sets, reps: min, weight: heavier, reason: "weight" }
}
