// src/lib/exerciseChoices.js
// What the workout form offers when an exercise is being chosen. Pure functions, tested with Vitest.
import { exercises as builtIn } from "../data/exercises.js"
import { knownExerciseNames, matchExercise } from "./exerciseNames.js"
import { workoutTypeLabel } from "./workoutTypes.js"

const MAX_OWN = 20
const keyOf = (name) => String(name ?? "").trim().toLowerCase()

// Without repeats in other letters; the first spelling stays.
function distinct(names) {
  const seen = new Map()
  for (const name of names) if (keyOf(name) && !seen.has(keyOf(name))) seen.set(keyOf(name), String(name).trim())
  return [...seen.values()]
}

// { own, more } for a workout of `type`. own: what the lifter did in such workouts, the most recent first.
// more: [{ label, names }], the built-in ones without those. A full body workout is made of all the types.
export function exerciseChoices(workouts, type) {
  const same = (workouts || []).filter((w) => w?.type === type).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const own = distinct(same.flatMap((w) => (w.exercises || []).map((ex) => ex?.name))).slice(0, MAX_OWN)
  const taken = new Set(own.map(keyOf))
  const types = type === "fullbody" ? Object.keys(builtIn) : [type]
  const more = types
    .map((value) => ({ label: workoutTypeLabel(value), names: (builtIn[value] || []).filter((name) => !taken.has(keyOf(name))) }))
    .filter(({ names }) => names.length)
  return { own, more }
}

// Every name to offer while one is typed: the lifter's own first.
export const allExerciseNames = (workouts) => distinct(knownExerciseNames(workouts))

// What a typed name is: { known } when there is such an exercise, spelled as it is there; { similar } when it is probably
// another name of one ("Barbell Bench Press"); else {}.
export function recognize(typed, names) {
  if (!keyOf(typed)) return {}
  const known = names.find((name) => keyOf(name) === keyOf(typed))
  if (known) return { known }
  const similar = matchExercise(typed, names)
  return similar ? { similar } : {}
}
