// src/lib/setLog.js
// The sets of an exercise as they were done. A workout stores entries of equal sets,
// { id, name, sets, reps, weight (kg) }; sets that differ are entries of the same exercise next to
// each other: 2×8 and 1×7 at 80 kg, then 1×6 at 75 kg. The import from other apps writes them this way
// too. The functions here read such entries as one exercise and change single sets of it.
// Pure functions, tested with Vitest.
import { formatWeight } from "./preferences.js"

const keyOf = (name) => String(name ?? "").trim().toLowerCase()

// [{ name, start, entries }]: the exercises of a workout in order; `start` is the position of the first entry.
export function groupExercises(exercises) {
  const groups = []
  ;(Array.isArray(exercises) ? exercises : []).forEach((ex, i) => {
    const last = groups.at(-1)
    const key = keyOf(ex?.name)
    if (last && key && keyOf(last.name) === key) last.entries.push(ex)
    else groups.push({ name: ex?.name, start: i, entries: [ex] })
  })
  return groups
}

export const setCount = (entries) => entries.reduce((sum, ex) => sum + (Math.trunc(Number(ex?.sets)) || 0), 0)

// A file can say anything; more sets than this in one entry aren't written out.
const MAX_SETS = 1000

// One { reps, weight } for each set.
export function setsOf(entries) {
  return entries.flatMap((ex) =>
    Array.from({ length: Math.min(Math.trunc(Number(ex?.sets)) || 0, MAX_SETS) }, () => ({ reps: ex.reps, weight: ex.weight })),
  )
}

// `list` with the sets of the exercise that starts at `start` replaced. The first entry keeps its id, and the
// others theirs as far as they go: the form keys its rows and the ticked-off sets by the first one.
function withSets(list, start, sets, newId) {
  const group = groupExercises(list).find((g) => g.start === start)
  if (!group || !sets.length) return list
  const ids = group.entries.map((ex) => ex.id)
  const entries = []
  for (const { reps, weight } of sets) {
    const last = entries.at(-1)
    if (last && last.reps === reps && last.weight === weight) last.sets++
    else entries.push({ id: ids.shift() ?? newId(), name: group.name, sets: 1, reps, weight })
  }
  return [...list.slice(0, start), ...entries, ...list.slice(start + group.entries.length)]
}

const setsAt = (list, start) => setsOf(groupExercises(list).find((g) => g.start === start)?.entries ?? [])

// values: { reps } or { weight } or both. What isn't in it stays exactly as it was stored.
export function changeSet(list, start, index, values, newId) {
  return withSets(list, start, setsAt(list, start).map((set, i) => (i === index ? { ...set, ...values } : set)), newId)
}

// Every set after `index` like that one.
export function repeatSet(list, start, index, newId) {
  const sets = setsAt(list, start)
  return withSets(list, start, sets.map((set, i) => (i > index ? sets[index] : set)), newId)
}

// One more set like the last one.
export function addSet(list, start, newId) {
  const sets = setsAt(list, start)
  return withSets(list, start, [...sets, sets.at(-1)].filter(Boolean), newId)
}

export function removeSet(list, start, index, newId) {
  return withSets(list, start, setsAt(list, start).filter((_, i) => i !== index), newId)
}

// More different sets than this are written as "4×8, 3×7" instead of one by one.
const MAX_LISTED = 8

// "4×8 · 80 kg", or for sets that differ "8, 8, 7 · 80 kg + 1×6 · 75 kg".
export function formatSets(entries, units) {
  const weightText = (kg) => (Number(kg) > 0 ? ` · ${formatWeight(kg, units, { locale: "cs-CZ" })}` : "")
  if (entries.length === 1) return `${entries[0].sets}×${entries[0].reps}${weightText(entries[0].weight)}`
  const runs = []
  for (const ex of entries) {
    const last = runs.at(-1)
    if (last && Number(last[0].weight) === Number(ex.weight)) last.push(ex)
    else runs.push([ex])
  }
  return runs
    .map((run) => {
      const same = run.every((ex) => ex.reps === run[0].reps)
      const reps = same
        ? `${setCount(run)}×${run[0].reps}`
        : setCount(run) > MAX_LISTED
          ? run.map((ex) => `${ex.sets}×${ex.reps}`).join(", ")
          : setsOf(run).map((set) => set.reps).join(", ")
      // The weight stays on one line with the last repetitions.
      return reps + weightText(run[0].weight).replaceAll(" ", "\u00a0")
    })
    .join(" + ")
}

// Sets this close to the working weight are working sets too (the last one done a little lighter).
const CLOSE = 0.9

// What to start from next time, { sets, reps, weight }: the weight most sets were done with (the heavier of
// two), the fewest repetitions with it, and how many sets were done with it or a little less. A heavier single
// isn't one of them. `lighter`: how many of the sets were done with less. Null without sets.
export function workingSets(entries) {
  const byWeight = new Map()
  for (const set of setsOf(entries)) {
    const weight = Number(set.weight) || 0
    byWeight.set(weight, [...(byWeight.get(weight) ?? []), Number(set.reps) || 0])
  }
  let best = null
  for (const [weight, reps] of byWeight) {
    if (!best || reps.length > best.reps.length || (reps.length === best.reps.length && weight > best.weight)) best = { weight, reps }
  }
  if (!best) return null
  let lighter = 0
  for (const [weight, reps] of byWeight) if (weight >= best.weight * CLOSE && weight < best.weight) lighter += reps.length
  return { sets: best.reps.length + lighter, reps: Math.min(...best.reps), weight: best.weight, ...(lighter && { lighter }) }
}
