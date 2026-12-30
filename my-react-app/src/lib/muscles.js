// src/lib/muscles.js
// Weekly hard sets per muscle group. Pure functions, tested with Vitest.
//
// Each exercise has primary muscles (one set counts as 1) and secondary ones
// (one set counts as 0.5). This "fractional" counting is the method Pelland et
// al. (2024) found to fit the dose-response data best: four sets of rows are
// four sets for the back and two for the biceps.
import { parseLocalDate } from "./stats.js"
import { startOfWeek, toIsoDate } from "./adherence.js"
import { isWarmup } from "./warmups.js"
import { msg } from "./i18n.js"

// In the order they are shown: upper body front to back, then legs, then core.
export const MUSCLES = [
  { id: "chest", label: msg("Hrudník") },
  { id: "shoulders", label: msg("Ramena") },
  { id: "triceps", label: msg("Triceps") },
  { id: "back", label: msg("Záda") },
  { id: "biceps", label: msg("Biceps") },
  { id: "quads", label: msg("Kvadricepsy") },
  { id: "hamstrings", label: msg("Hamstringy") },
  { id: "glutes", label: msg("Hýždě") },
  { id: "calves", label: msg("Lýtka") },
  { id: "abs", label: msg("Břicho") },
]

// What a name can be assigned by hand: a muscle, or "none" (conditioning, counted for nothing).
export const MUSCLE_CHOICES = [...MUSCLES.map(({ id }) => id), "none"]

// A commonly used target band for hypertrophy, in sets per muscle per week.
export const TARGET_SETS = { min: 10, max: 20 }

const m = (primary, secondary = []) => ({ primary, secondary })
const NONE = m([]) // conditioning: counted for no muscle, and not "unknown" either

// The built-in exercises (src/data/exercises.js), keyed by lower-case name.
const BUILT_IN = {
  "bench press (barbell)": m(["chest"], ["triceps", "shoulders"]),
  "incline bench press (dumbbell)": m(["chest"], ["shoulders", "triceps"]),
  "dumbbell shoulder press": m(["shoulders"], ["triceps"]),
  "overhead press (barbell)": m(["shoulders"], ["triceps"]),
  "lateral raise (dumbbell)": m(["shoulders"]),
  "triceps pushdown (cable)": m(["triceps"]),
  "overhead triceps extension": m(["triceps"]),
  "dips (chest)": m(["chest"], ["triceps", "shoulders"]),
  "pec deck fly": m(["chest"]),
  "cable crossovers": m(["chest"]),
  "deadlift (conventional)": m(["glutes", "hamstrings"], ["back", "quads"]),
  "pull-up": m(["back"], ["biceps"]),
  "bent over row (barbell)": m(["back"], ["biceps"]),
  "lat pulldown": m(["back"], ["biceps"]),
  "seated cable row": m(["back"], ["biceps"]),
  "face pull": m(["shoulders"], ["back"]),
  "barbell curl": m(["biceps"]),
  "hammer curl (dumbbell)": m(["biceps"]),
  "shrugs (dumbbell)": m(["back"]),
  "rear delt fly": m(["shoulders"]),
  "squat (barbell back)": m(["quads", "glutes"]),
  "front squat": m(["quads"], ["glutes"]),
  "romanian deadlift": m(["hamstrings", "glutes"], ["back"]),
  "leg press": m(["quads"], ["glutes"]),
  "bulgarian split squat": m(["quads", "glutes"]),
  "walking lunge": m(["quads", "glutes"]),
  "leg extension": m(["quads"]),
  "leg curl (lying)": m(["hamstrings"]),
  "standing calf raise": m(["calves"]),
  "seated calf raise": m(["calves"]),
  plank: m(["abs"]),
  "hanging leg raise": m(["abs"]),
  "cable crunch": m(["abs"]),
  "russian twist": m(["abs"]),
  "dead bug": m(["abs"]),
  "ab wheel rollout": m(["abs"]),
  "pull-up (assisted)": m(["back"], ["biceps"]),
  "push-up": m(["chest"], ["triceps", "shoulders"]),
  "bodyweight squat": m(["quads"], ["glutes"]),
  burpee: NONE,
  "mountain climber": NONE,
}

// Custom names: the first rule whose pattern matches wins, so the more specific
// movements come before the general ones (a leg curl before a curl, an upright
// row before a row, a Romanian deadlift before a deadlift).
const RULES = [
  [/\bcalf\b|\bcalves\b/, m(["calves"])],
  [/\b(leg|hamstring|nordic)\s*curls?\b|\bnordic\b/, m(["hamstrings"])],
  [/\bromanian\b|\brdl\b|\bstiff/, m(["hamstrings", "glutes"], ["back"])],
  [/\bdeadlift/, m(["glutes", "hamstrings"], ["back", "quads"])],
  [/\bhip thrust|\bglute/, m(["glutes"], ["hamstrings"])],
  [/\bleg extension/, m(["quads"])],
  [/\bsquat|\bleg press|\blunge|\bhack\b|\bstep[- ]?ups?\b/, m(["quads", "glutes"])],
  [/\btriceps?\b|\bpushdown|\bskull ?crusher|\bkickback|\bfrench press/, m(["triceps"])],
  [/\bcurls?\b/, m(["biceps"])],
  [/\blateral raise|\brear delt|\bface pull|\bupright row|\bfront raise|\breverse fly/, m(["shoulders"])],
  [/\bshoulder press|\boverhead press|\bmilitary|\barnold|\bohp\b/, m(["shoulders"], ["triceps"])],
  [/\bfly|\bflye|\bcrossover|\bpec\b/, m(["chest"])],
  [/\bbench|\bchest press|\bpush[- ]?ups?\b|\bdips?\b/, m(["chest"], ["triceps", "shoulders"])],
  [/\bshrugs?\b/, m(["back"])],
  [/\brows?\b|\bpulldown|\bpull[- ]?ups?\b|\bchin[- ]?ups?\b|\blat\b|\blats\b/, m(["back"], ["biceps"])],
  [/\bcrunch|\bplank|\bleg raise|\bsit[- ]?ups?\b|\babs?\b|\bcore\b|\btwist|\brollout|\bdead bug/, m(["abs"])],
  [/\bburpee|\bmountain climber|\bjumping jack|\brun\b|\bbike\b|\browing machine/, NONE],
]

const nameKey = (name) => String(name ?? "").trim().toLowerCase()

// The owner's choice for a name ({ "sled push": "quads" }, from the preferences), or undefined.
function assignedTo(assigned, key) {
  const muscle = assigned?.[key]
  return MUSCLE_CHOICES.includes(muscle) ? muscle : undefined
}

// { primary: [ids], secondary: [ids] } for an exercise name, or null when the
// name says nothing the rules understand. A muscle assigned by hand wins over
// everything else and counts as the one primary muscle.
export function musclesFor(name, assigned = {}) {
  const key = nameKey(name)
  if (!key) return null
  const muscle = assignedTo(assigned, key)
  if (muscle) return muscle === "none" ? NONE : m([muscle])
  if (BUILT_IN[key]) return BUILT_IN[key]
  for (const [pattern, muscles] of RULES) {
    if (pattern.test(key)) return muscles
  }
  return null
}

function setCount(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

function emptyTotals() {
  return Object.fromEntries(MUSCLES.map(({ id }) => [id, 0]))
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

// This week (Monday to Sunday) and the week before, as ISO date ranges.
function twoWeeks(today) {
  const thisMonday = startOfWeek(today)
  return {
    thisWeek: { from: toIsoDate(thisMonday), to: toIsoDate(addDays(thisMonday, 6)), totals: emptyTotals() },
    lastWeek: { from: toIsoDate(addDays(thisMonday, -7)), to: toIsoDate(addDays(thisMonday, -1)), totals: emptyTotals() },
  }
}

function weekOf(weeks, date) {
  if (!parseLocalDate(date)) return null
  if (date >= weeks.thisWeek.from && date <= weeks.thisWeek.to) return weeks.thisWeek
  if (date >= weeks.lastWeek.from && date <= weeks.lastWeek.to) return weeks.lastWeek
  return null
}

// Sets per muscle for the week of `today` (Monday to Sunday) and the week before.
// Every logged set counts, bodyweight ones too, but warm-ups don't: their `sets` is 0.
// `assigned` holds the muscles chosen by hand for names the rules don't know.
// Names still unknown are returned in `unknown` with their sets this week, so
// the card can say what wasn't counted and offer to assign them.
export function weeklyMuscleSets(workouts, today = new Date(), assigned = {}) {
  const weeks = twoWeeks(today)
  const unknown = new Map() // lower-case name -> { name, sets }

  for (const w of workouts || []) {
    const week = weekOf(weeks, w?.date)
    if (!week) continue

    for (const ex of w.exercises || []) {
      const sets = setCount(ex?.sets)
      if (!sets) continue
      const muscles = musclesFor(ex.name, assigned)
      if (!muscles) {
        if (week !== weeks.thisWeek) continue
        const key = nameKey(ex.name)
        if (!key) continue
        const entry = unknown.get(key) ?? { name: String(ex.name).trim(), sets: 0 }
        entry.sets += sets
        unknown.set(key, entry)
        continue
      }
      for (const id of muscles.primary) week.totals[id] += sets
      for (const id of muscles.secondary) week.totals[id] += sets / 2
    }
  }

  return { ...weeks, unknown: [...unknown.values()].sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name)) }
}

// The hand assignments that this or last week's log uses, once per name, in log
// order: [{ name (as first logged), muscle }]. Older ones stay stored but aren't
// listed, so the card only offers to undo what it is counting.
export function assignedIn(workouts, today = new Date(), assigned = {}) {
  const weeks = twoWeeks(today)
  const found = new Map()
  for (const w of workouts || []) {
    if (!weekOf(weeks, w?.date)) continue
    for (const ex of w.exercises || []) {
      const key = nameKey(ex?.name)
      const muscle = assignedTo(assigned, key)
      if (muscle && !isWarmup(ex) && !found.has(key)) found.set(key, { name: String(ex.name).trim(), muscle })
    }
  }
  return [...found.values()]
}

// The Monday (ISO date) of the oldest week with at least one logged set, or null.
// The card's week picker goes back no further than this.
export function firstWeek(workouts) {
  let oldest = null
  for (const w of workouts || []) {
    const date = parseLocalDate(w?.date)
    if (!date || !(w.exercises || []).some((ex) => setCount(ex?.sets) > 0)) continue
    if (!oldest || date < oldest) oldest = date
  }
  return oldest ? toIsoDate(startOfWeek(oldest)) : null
}

// Every muscle's sets per week for the `weeks` weeks (Monday to Sunday) ending with the week
// of `today`, oldest first: { weeks: [{ from, to }], sets: { chest: [n, …], … } }. Counted like
// weeklyMuscleSets (hand assignments, primary 1, secondary ½). Weeks before the first logged
// set are null: the lifter wasn't logging yet, which is not the same as a week without the
// muscle (0).
export function muscleTrends(workouts, { weeks = 8, today = new Date(), assigned = {} } = {}) {
  const lastMonday = startOfWeek(today)
  const list = []
  for (let i = weeks - 1; i >= 0; i--) {
    const monday = addDays(lastMonday, -7 * i)
    list.push({ from: toIsoDate(monday), to: toIsoDate(addDays(monday, 6)) })
  }
  const first = firstWeek(workouts)
  const start = list.map(({ from }) => (first === null || from < first ? null : 0))
  const sets = Object.fromEntries(MUSCLES.map(({ id }) => [id, [...start]]))
  const indexOf = new Map(list.map(({ from }, i) => [from, i]))

  for (const w of workouts || []) {
    const date = parseLocalDate(w?.date)
    const week = date ? indexOf.get(toIsoDate(startOfWeek(date))) : undefined
    if (week === undefined) continue
    for (const ex of w.exercises || []) {
      const count = setCount(ex?.sets)
      if (!count) continue
      const muscles = musclesFor(ex.name, assigned)
      if (!muscles) continue
      for (const id of muscles.primary) sets[id][week] += count
      for (const id of muscles.secondary) sets[id][week] += count / 2
    }
  }
  return { weeks: list, sets }
}

// One muscle's part of it: [{ from, to, sets }].
export function muscleTrend(workouts, muscle, options) {
  const { weeks, sets } = muscleTrends(workouts, options)
  return weeks.map((week, i) => ({ ...week, sets: sets[muscle][i] }))
}

// "below" | "within" | "above" the target band. Zero sets is "below".
export function targetZone(sets, target = TARGET_SETS) {
  if (sets < target.min) return "below"
  if (sets > target.max) return "above"
  return "within"
}
