// src/lib/warmupPlan.js
// Warm-ups to do before a working weight: the empty bar, then half of it and up, with fewer and fewer
// repetitions. Only for exercises loaded with plates, where the app knows which weights can be made.
// Pure function, tested with Vitest.
import { barWeight, loadBar } from "./plates.js"
import { fromDisplayWeight, toDisplayWeight } from "./preferences.js"

const EMPTY_BAR_REPS = 10
const STEPS = [
  { share: 0.5, reps: 5 },
  { share: 0.7, reps: 3 },
  { share: 0.85, reps: 2 },
]

// weight: the working weight in kg. loading: "barbell" | "machine" | "landmine" | "none" (lib/plates.js).
// bar, plates: from Settings. Returns [{ reps, weight (kg) }], each heavier than the one before and lighter
// than the working weight; rounded down to what the plates make, so light weights get fewer of them.
export function proposeWarmups(weight, { loading, units = "metric", bar = "standard", plates = [] }) {
  if (!(Number(weight) > 0) || loading === "none") return []
  const working = toDisplayWeight(weight, units)
  const empty = loading === "barbell" ? barWeight(bar, units) : 0
  const sets = [{ target: empty, reps: EMPTY_BAR_REPS }, ...STEPS.map(({ share, reps }) => ({ target: working * share, reps }))]
  const result = []
  let last = 0
  for (const { target, reps } of sets) {
    const { status, loaded } = loadBar(target, { bar: empty, plates, sides: loading === "landmine" ? 1 : 2 })
    if (status === "belowBar" || loaded <= last || loaded >= working) continue
    last = loaded
    result.push({ reps, weight: fromDisplayWeight(loaded, units) })
  }
  return result
}
