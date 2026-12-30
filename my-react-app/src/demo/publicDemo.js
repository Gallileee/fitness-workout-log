// src/demo/publicDemo.js
// What someone who opens the live app with ?demo sees (lib/demoMode.js): the in-memory client with half a
// year of believable training instead of its eight tidy weeks. Dates count back from today; the numbers are
// the same for everybody.
import { replaceTable, supabase } from "./demoSupabaseClient.js"
import { DEMO_USER, demoStorage } from "../lib/demoMode.js"
import { exerciseNotes } from "../lib/exerciseNotes.js"
import { goalsKey } from "../lib/goals.js"
import { supersetField } from "../lib/supersets.js"
import { msg, t } from "../lib/i18n.js"

const WEEKS = 26
const HOLIDAY = 12 // the week without training
const LIGHTER = [7, 16] // weeks with less weight and one set less
const user_id = DEMO_USER.userId

export const DEMO_PLAN = ["push", "off", "pull", "off", "legs", "off", "off"]

// from, to: the weight at the start and where the progress levels off, or (steady) at the end of half a year. step: of its
// weights, 2.5 kg unless said. heavy: a single after the sets now and then.
const LIFTS = {
  push: [
    { name: "Bench Press (Barbell)", sets: 4, reps: 6, from: 60, to: 90, heavy: true, warmups: [[10, 20], [5, 42.5], [3, 60]] },
    { name: "Overhead Press (Barbell)", sets: 3, reps: 8, from: 35, to: 50, stuckFrom: 19 }, // the demo shows what the app says about it
    { name: "Lateral Raise (Dumbbell)", sets: 3, reps: 12, from: 6.25, to: 15, step: 1.25, steady: true, superset: "1" },
    { name: "Triceps Pushdown (Cable)", sets: 3, reps: 10, from: 20, to: 42.5, steady: true, superset: "1" },
  ],
  pull: [
    { name: "Deadlift (Conventional)", sets: 3, reps: 5, from: 90, to: 145, heavy: true, warmups: [[8, 60], [4, 90]] },
    { name: "Pull-up", sets: 3, reps: 5, from: 0, to: 0 },
    { name: "Seated Cable Row", sets: 3, reps: 8, from: 45, to: 75, steady: true },
    { name: "Barbell Curl", sets: 3, reps: 8, from: 17.5, to: 35, steady: true },
  ],
  legs: [
    { name: "Squat (Barbell Back)", sets: 4, reps: 5, from: 75, to: 120, heavy: true, warmups: [[10, 20], [5, 50], [3, 75]] },
    { name: "Romanian Deadlift", sets: 3, reps: 8, from: 60, to: 97.5, steady: true },
    { name: "Standing Calf Raise", sets: 4, reps: 12, from: 40, to: 80, steady: true },
    { name: "Plank", sets: 3, reps: 30, from: 0, to: 0, timed: true },
  ],
}

// Goals are kept in the browser (lib/goals.js); the demo has a storage of its own.
export const DEMO_GOALS = {
  "deadlift (conventional)": { weight: 175, reps: 1 },
  "bench press (barbell)": { weight: 105, reps: 1 },
  "squat (barbell back)": { weight: 140, reps: 5 },
}

const NOTES = {
  4: msg("Málo spánku, poslední série už nešla."),
  7: msg("Lehčí týden."),
  11: msg("Před dovolenou."),
  13: msg("První trénink po dovolené, opatrně."),
  16: msg("Lehčí týden."),
  21: msg("Nejlepší trénink za dlouhou dobu."),
  24: msg("Technika mnohem lepší, příště přidat."),
}

const toIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
const toPlates = (kg, step = 2.5) => Math.round(kg / step) * step

// mulberry32: numbers from 0 to 1 that only look random.
function numbers(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Monday of the week `back` weeks before today's.
const monday = (today, back) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - 7 * back)

// Fast at first, then slower: about 90 % of the way after half a year.
const weightIn = (lift, week, part = 1) =>
  toPlates(lift.from + (lift.to - lift.from) * (lift.steady ? week / WEEKS : 1 - Math.exp(-week / 11)) * part, lift.step)

// The entries of one lift in week `week` (0 is the oldest).
function entriesOf(lift, week, random) {
  if (lift.timed) return [{ name: lift.name, sets: lift.sets, reps: lift.reps + 5 * Math.floor(week / 2), weight: 0, timed: true }]
  const lighter = LIGHTER.includes(week)
  const stuck = week > lift.stuckFrom
  const reached = stuck ? lift.stuckFrom : week
  const weight = weightIn(lift, reached, lighter ? 0.75 : 1)
  // While the weight stays, there is one more repetition every week.
  let more = 0
  while (!lighter && !stuck && more < reached && weightIn(lift, reached - more - 1) === weight) more++
  const reps = lift.to ? lift.reps + more : lift.reps + Math.floor(week / 3)
  const sets = lift.sets - (lighter ? 1 : 0)
  const entry = (count, r, w) => ({ name: lift.name, sets: count, reps: r, weight: w, ...(week >= WEEKS - 8 && supersetField(lift)) })

  const warmups = week >= WEEKS - 6 ? (lift.warmups ?? []).map(([r, w]) => ({ ...entry(0, r, w), warmupSets: 1 })) : []
  const withReserve = (list, left) => {
    const last = list.pop() // how it felt is written down for the last set
    return [...list, ...(last.sets > 1 ? [{ ...last, sets: last.sets - 1 }] : []), { ...last, sets: 1, rpe: 10 - left }]
  }
  const luck = random()
  const worse = !lighter && (stuck || luck < 0.35)
  const done = worse ? [entry(sets - 1, reps, weight), entry(1, reps - 1 - Math.floor(random() * 2), weight)] : [entry(sets, reps, weight)]
  const work = week < WEEKS - 10 ? done : withReserve(done, lighter ? 4 : worse ? 0 : 1 + Math.floor(luck * 3))
  if (lift.heavy && week % 5 === 4 && !lighter) work.push(entry(1, 1, toPlates(weight * 1.12)))
  // One long set with less weight at the end.
  else if (lift.heavy && week % 5 === 1 && !lighter) work.push(entry(1, lift.reps + 5, toPlates(weight * 0.8)))
  return [...warmups, ...work]
}

// Rows of the workouts table, newest first. Nothing on `today`: the overview then offers to start.
export function halfYear(today) {
  const random = numbers(2026)
  const rows = []
  for (let week = 0; week < WEEKS; week++) {
    DEMO_PLAN.forEach((type, day) => {
      if (type === "off") return
      const missed = random() < 0.06
      const exercises = LIFTS[type].flatMap((lift) => entriesOf(lift, week, random))
      const date = monday(today, WEEKS - 1 - week)
      date.setDate(date.getDate() + day)
      if (week === HOLIDAY || missed || date >= new Date(today.getFullYear(), today.getMonth(), today.getDate())) return
      const id = `demo-${week}-${type}`
      rows.push({
        id,
        user_id,
        date: toIso(date),
        type,
        note: type === "push" ? t(NOTES[week] ?? "") : "",
        exercises: exercises.map((entry, i) => ({ id: `${id}-${i}`, ...entry })),
      })
    })
  }
  return rows.reverse()
}

const now = new Date()
demoStorage().setItem(goalsKey(user_id), JSON.stringify(DEMO_GOALS))
demoStorage().setItem(exerciseNotes.keyFor(user_id), JSON.stringify({ "deadlift (conventional)": { note: t("Pás až od 140 kg, tyč u holení."), rest: 180 } }))
replaceTable("workouts", halfYear(now))
replaceTable("weekly_plans", [{ id: "demo-plan", user_id, days: DEMO_PLAN }])
replaceTable("weekly_plan_history", [{ user_id, week_start: toIso(monday(now, WEEKS - 1)), days: DEMO_PLAN }])

export { supabase }
