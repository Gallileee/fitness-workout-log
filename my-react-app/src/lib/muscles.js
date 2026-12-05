// src/lib/muscles.js
// Weekly hard sets per muscle group. Pure functions, tested with Vitest.
//
// Each exercise has primary muscles (one set counts as 1) and secondary ones
// (one set counts as 0.5). This "fractional" counting is the method Pelland et
// al. (2024) found to fit the dose-response data best: four sets of rows are
// four sets for the back and two for the biceps.
import { parseLocalDate } from "./stats.js"
import { startOfWeek, toIsoDate } from "./adherence.js"

// In the order they are shown: upper body front to back, then legs, then core.
export const MUSCLES = [
  { id: "chest", label: "Hrudník" },
  { id: "shoulders", label: "Ramena" },
  { id: "triceps", label: "Triceps" },
  { id: "back", label: "Záda" },
  { id: "biceps", label: "Biceps" },
  { id: "quads", label: "Kvadricepsy" },
  { id: "hamstrings", label: "Hamstringy" },
  { id: "glutes", label: "Hýždě" },
  { id: "calves", label: "Lýtka" },
  { id: "abs", label: "Břicho" },
]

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

// { primary: [ids], secondary: [ids] } for an exercise name, or null when the
// name says nothing the rules understand.
export function musclesFor(name) {
  const key = String(name ?? "").trim().toLowerCase()
  if (!key) return null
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

// Sets per muscle for the week of `today` (Monday to Sunday) and the week before.
// Every logged set counts, bodyweight ones too; the app has no warm-up sets.
// Names the rules don't understand are returned in `unknown` with their sets
// this week, so the card can say what wasn't counted.
export function weeklyMuscleSets(workouts, today = new Date()) {
  const thisMonday = startOfWeek(today)
  const weeks = {
    thisWeek: { from: toIsoDate(thisMonday), to: toIsoDate(addDays(thisMonday, 6)), totals: emptyTotals() },
    lastWeek: { from: toIsoDate(addDays(thisMonday, -7)), to: toIsoDate(addDays(thisMonday, -1)), totals: emptyTotals() },
  }
  const unknown = new Map() // lower-case name -> { name, sets }

  for (const w of workouts || []) {
    if (!parseLocalDate(w?.date)) continue
    const week = w.date >= weeks.thisWeek.from && w.date <= weeks.thisWeek.to
      ? weeks.thisWeek
      : w.date >= weeks.lastWeek.from && w.date <= weeks.lastWeek.to
        ? weeks.lastWeek
        : null
    if (!week) continue

    for (const ex of w.exercises || []) {
      const sets = setCount(ex?.sets)
      if (!sets) continue
      const muscles = musclesFor(ex.name)
      if (!muscles) {
        if (week !== weeks.thisWeek) continue
        const key = String(ex.name ?? "").trim().toLowerCase()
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

// "below" | "within" | "above" the target band. Zero sets is "below".
export function targetZone(sets, target = TARGET_SETS) {
  if (sets < target.min) return "below"
  if (sets > target.max) return "above"
  return "within"
}
