// src/lib/exerciseNames.js
// Matches exercise names from an import to the names the app already knows
// (its built-in list and the owner's history), so that "Barbell Bench Press"
// from another app continues the history of "Bench Press (Barbell)" instead
// of starting a new exercise. Pure functions, tested with Vitest.
//
// A name is compared as a set of words, so word order, brackets, hyphens,
// case and plurals don't matter ("Shrug (Dumbbell)" = "Shrugs (Dumbbell)",
// "Pull Up" = "Pull-up"). The equipment words are compared on their own: two
// names with different equipment never match, but a name without equipment
// matches one with it ("Lat Pulldown (Cable)" = "Lat Pulldown"). A match is
// only made when exactly one known name fits; anything else is left to the
// owner in the import preview.
import { isTimed } from "./timed.js"
import { exercises as builtIn } from "../data/exercises.js"
import { isWarmup, setFields, setsIn } from "./warmups.js"

const EQUIPMENT = new Set(["barbell", "dumbbell", "cable", "machine", "smith", "kettlebell", "band", "bodyweight", "ez"])

// Words that are spelled together or abbreviated in some apps.
const EXPAND = {
  pullup: ["pull", "up"],
  chinup: ["chin", "up"],
  pushup: ["push", "up"],
  situp: ["sit", "up"],
  db: ["dumbbell"],
  bb: ["barbell"],
  kb: ["kettlebell"],
  ohp: ["overhead", "press"],
  rdl: ["romanian", "deadlift"],
}

// Words that only say "the usual kind" and don't tell exercises apart.
const FILLER = new Set(["conventional", "exercise"])

// Different names of the same movement, as sorted word lists without equipment.
const SAME_AS = {
  squat: "back squat", // "Squat (Barbell)" is the back squat
  "bicep curl": "curl", // "Bicep Curl (Barbell)" = "Barbell Curl"
}

function singular(word) {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word
}

// { core, equipment }: the movement's words and the equipment words, each as a
// sorted, space-joined key.
export function nameKey(name) {
  const words = String(name ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .flatMap((w) => EXPAND[w] ?? [w])
    .map(singular)
    .filter((w) => !FILLER.has(w))
  const core = [...new Set(words.filter((w) => !EQUIPMENT.has(w)))].sort().join(" ")
  const equipment = [...new Set(words.filter((w) => EQUIPMENT.has(w)))].sort().join(" ")
  return { core: SAME_AS[core] ?? core, equipment }
}

function compatible(a, b) {
  return a.core === b.core && (a.equipment === b.equipment || !a.equipment || !b.equipment)
}

export const BUILT_IN_EXERCISES = Object.values(builtIn).flat()

// The names the app knows: the owner's own first (from their workouts), then
// the built-in list, without repeats.
export function knownExerciseNames(workouts) {
  const own = (workouts || []).flatMap((w) => (w?.exercises || []).map((ex) => String(ex?.name ?? "").trim()))
  return [...new Set([...own, ...BUILT_IN_EXERCISES].filter(Boolean))]
}

// The known name an imported name should become, or null when there is no
// single fitting one. A name that is already known (ignoring case) is itself.
export function matchExercise(name, known) {
  const trimmed = String(name ?? "").trim()
  const exact = known.find((k) => k.toLowerCase() === trimmed.toLowerCase())
  if (exact) return exact
  const key = nameKey(trimmed)
  // Same words and equipment beat a match that only leaves the equipment out.
  const same = known.filter((k) => {
    const other = nameKey(k)
    return other.core === key.core && other.equipment === key.equipment
  })
  if (same.length) return same.length === 1 ? same[0] : null
  const fitting = known.filter((k) => compatible(key, nameKey(k)))
  return fitting.length === 1 ? fitting[0] : null
}

// For the preview: every distinct exercise name in the imported workouts that
// the app doesn't know as it is, with the suggested known name (or null).
// In order of first appearance.
export function namesToReview(imported, known) {
  const lower = new Set(known.map((k) => k.toLowerCase()))
  const seen = new Set()
  const rows = []
  for (const w of imported) {
    for (const ex of w.exercises) {
      if (seen.has(ex.name) || lower.has(ex.name.toLowerCase())) continue
      seen.add(ex.name)
      rows.push({ name: ex.name, suggestion: matchExercise(ex.name, known) })
    }
  }
  return rows
}

// The workouts with names replaced by map[name] where it's set. Entries that
// end up next to each other with the same name, reps and weight are joined, as
// the import does for sets.
export function renameExercises(imported, map) {
  return imported.map((w) => {
    const exercises = []
    for (const ex of w.exercises) {
      const name = map[ex.name] || ex.name
      const last = exercises.at(-1)
      if (last && last.name === name && last.reps === ex.reps && last.weight === ex.weight && isTimed(last) === isTimed(ex) && isWarmup(last) === isWarmup(ex)) {
        Object.assign(last, setFields(setsIn(last) + setsIn(ex), isWarmup(ex)))
      } else {
        exercises.push({ ...ex, name })
      }
    }
    return { ...w, exercises }
  })
}
