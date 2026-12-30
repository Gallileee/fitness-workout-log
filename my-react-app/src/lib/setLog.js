// src/lib/setLog.js
// The sets of an exercise as they were done. A workout stores entries of equal sets,
// { id, name, sets, reps, weight (kg) }; sets that differ are entries of the same exercise next to
// each other: 2×8 and 1×7 at 80 kg, then 1×6 at 75 kg. The import from other apps writes them this way
// too. The functions here read such entries as one exercise and change single sets of it.
// Warm-up sets are entries of their own too: lib/warmups.js.
// Pure functions, tested with Vitest.
import { effortField, reserveOf } from "./effort.js"
import { weightText } from "./assisted.js"
import { supersetField } from "./supersets.js"
import { isTimed, repsText, timedField } from "./timed.js"
import { isWarmup, setFields, setsIn, workingEntries } from "./warmups.js"
import { t } from "./i18n.js"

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

// `list` with the exercise that starts at `start` moved by one place, up (-1) or down (1). Two exercises of the same name that
// come together this way become one, as everywhere.
export function moveExercise(list, start, by) {
  const groups = groupExercises(list)
  const at = groups.findIndex((g) => g.start === start)
  const to = at + by
  if (at < 0 || to < 0 || to >= groups.length) return list
  const [moved] = groups.splice(at, 1)
  groups.splice(to, 0, moved)
  return groups.flatMap((g) => g.entries)
}

// All sets of an exercise, warm-ups too.
export const setCount = (entries) => entries.reduce((sum, ex) => sum + setsIn(ex), 0)

// A file can say anything; more sets than this in one entry aren't written out.
const MAX_SETS = 1000

// One { reps, weight } for each set, with `warmup` on the warm-ups and maybe `rpe` (lib/effort.js) on the others.
export function setsOf(entries) {
  return entries.flatMap((ex) =>
    Array.from({ length: Math.min(setsIn(ex), MAX_SETS) }, () => ({
      reps: ex.reps,
      weight: ex.weight,
      ...timedField(ex),
      ...(isWarmup(ex) ? { warmup: true } : effortField(ex.rpe)),
    })),
  )
}

const sameKind = (a, b) => Boolean(a.warmup) === Boolean(b.warmup)

// "Rozcvička 1", "Série 1": the two kinds are numbered on their own.
export function setTitle(sets, index) {
  const number = sets.slice(0, index + 1).filter((set) => sameKind(set, sets[index])).length
  return sets[index].warmup ? t("Rozcvička {number}", { number }) : t("Série {number}", { number })
}

export const hasLaterSets = (sets, index) => sets.some((set, i) => i > index && sameKind(set, sets[index]))

// `list` with the sets of the exercise that starts at `start` replaced. The first entry keeps its id, and the
// others theirs as far as they go: the form keys its rows and the ticked-off sets by the first one.
function withSets(list, start, sets, newId) {
  const group = groupExercises(list).find((g) => g.start === start)
  if (!group || !sets.length) return list
  const ids = group.entries.map((ex) => ex.id)
  const superset = supersetField(group.entries.find((ex) => supersetField(ex).superset))
  const runs = []
  for (const set of sets) {
    const last = runs.at(-1)
    if (last && last.set.reps === set.reps && last.set.weight === set.weight && last.set.rpe === set.rpe && isTimed(last.set) === isTimed(set) && sameKind(last.set, set)) last.count++
    else runs.push({ set, count: 1 })
  }
  const entries = runs.map(({ set: { reps, weight, warmup, rpe, timed }, count }) => ({
    id: ids.shift() ?? newId(),
    name: group.name,
    ...setFields(count, warmup),
    reps,
    weight,
    ...timedField({ timed }),
    ...(!warmup && effortField(rpe)),
    ...superset,
  }))
  return [...list.slice(0, start), ...entries, ...list.slice(start + group.entries.length)]
}

const setsAt = (list, start) => setsOf(groupExercises(list).find((g) => g.start === start)?.entries ?? [])

// values: any of { reps, weight, warmup, rpe }. What isn't in it stays exactly as it was stored.
export function changeSet(list, start, index, values, newId) {
  return withSets(list, start, setsAt(list, start).map((set, i) => (i === index ? { ...set, ...values } : set)), newId)
}

// How hard a set was isn't known of another one that is only like it.
function asPlanned(set) {
  const planned = { ...set }
  delete planned.rpe
  return planned
}

// Every set after `index` like that one. Working sets stay working sets after a warm-up, and the other way round.
export function repeatSet(list, start, index, newId) {
  const sets = setsAt(list, start)
  return withSets(list, start, sets.map((set, i) => (i > index && sameKind(set, sets[index]) ? asPlanned(sets[index]) : set)), newId)
}

// One more set like the last one.
export function addSet(list, start, newId) {
  const sets = setsAt(list, start)
  return withSets(list, start, [...sets, ...sets.slice(-1).map(asPlanned)], newId)
}

export function removeSet(list, start, index, newId) {
  return withSets(list, start, setsAt(list, start).filter((_, i) => i !== index), newId)
}

// Warm-ups ([{ reps, weight }]) before the first working set.
export function addWarmups(list, start, warmups, newId) {
  const sets = setsAt(list, start)
  const at = sets.findIndex((set) => !set.warmup)
  if (at < 0) return list
  return withSets(list, start, [...sets.slice(0, at), ...warmups.map((set) => ({ ...set, warmup: true })), ...sets.slice(at)], newId)
}

// More different sets than this are written as "4×8, 3×7" instead of one by one.
const MAX_LISTED = 8

// The warm-ups, written the same way, or "".
export const formatWarmups = (entries, units) =>
  formatEntries(entries.filter(isWarmup).map((ex) => ({ ...ex, sets: setsIn(ex) })), units)

// The working sets: "4×8 · 80 kg", or for sets that differ "8, 8, 7 · 80 kg + 1×6 · 75 kg". "" without any.
export const formatSets = (entries, units) => formatEntries(workingEntries(entries), units)

function formatEntries(entries, units) {
  const withWeight = (kg) => (weightText(kg, units) ? ` · ${weightText(kg, units)}` : "")
  if (entries.length === 1) return `${entries[0].sets}×${repsText(entries[0])}${withWeight(entries[0].weight)}`
  const runs = []
  for (const ex of entries) {
    const last = runs.at(-1)
    if (last && Number(last[0].weight) === Number(ex.weight)) last.push(ex)
    else runs.push([ex])
  }
  return runs
    .map((run) => {
      const same = run.every((ex) => ex.reps === run[0].reps && isTimed(ex) === isTimed(run[0]))
      const reps = same
        ? `${setCount(run)}×${repsText(run[0])}`
        : setCount(run) > MAX_LISTED
          ? run.map((ex) => `${ex.sets}×${repsText(ex)}`).join(", ")
          : setsOf(run).map(repsText).join(", ")
      // The weight stays on one line with the last repetitions.
      return reps + withWeight(run[0].weight).replaceAll(" ", "\u00a0")
    })
    .join(" + ")
}

// Sets this close to the working weight are working sets too (the last one done a little lighter).
const CLOSE = 0.9

// What to start from next time, { sets, reps, weight }: the weight most sets were done with (the heavier of
// two), the fewest repetitions with it, and how many sets were done with it or a little less. A heavier single
// isn't one of them, and neither is a warm-up. `lighter`: how many of the sets were done with less.
// `reserve`: the fewest repetitions left with that weight, when someone said (lib/effort.js). Null without sets.
export function workingSets(entries) {
  const all = setsOf(workingEntries(entries))
  const timed = all.filter(isTimed).length * 2 > all.length // the kind most sets are
  const byWeight = new Map()
  const reserves = new Map() // the least that was left with each weight
  for (const set of all.filter((set) => isTimed(set) === timed)) {
    const weight = Number(set.weight) || 0
    byWeight.set(weight, [...(byWeight.get(weight) ?? []), Number(set.reps) || 0])
    const left = reserveOf(set)
    if (left !== null) reserves.set(weight, Math.min(left, reserves.get(weight) ?? left))
  }
  let best = null
  for (const [weight, reps] of byWeight) {
    if (!best || reps.length > best.reps.length || (reps.length === best.reps.length && weight > best.weight)) best = { weight, reps }
  }
  if (!best) return null
  let lighter = 0
  for (const [weight, reps] of byWeight) if (weight >= best.weight * CLOSE && weight < best.weight) lighter += reps.length
  return { sets: best.reps.length + lighter, reps: Math.min(...best.reps), weight: best.weight, ...(timed && { timed }), ...(lighter && { lighter }), ...(reserves.has(best.weight) && { reserve: reserves.get(best.weight) }) }
}
