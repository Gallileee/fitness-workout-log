// src/lib/foreignImport.js
// Reads workout exports from Strong and Hevy, which have one row per set,
// into this app's workouts, which store sets × reps × weight per exercise.
// Used by csvImport.js once the header shows where a file comes from.
//
// Column names follow the exports as of 2024–2025 (cross-checked with the
// openweight converter's parsers). Neither app documents its CSV, so the
// reader is lenient where it can be: columns are found by name in any order,
// unknown set types count as working sets, and several date styles are read.
//
// Mapping:
// - A workout is the rows with the same start date/time and workout name.
// - Within a workout, the sets of one exercise are collected in file order,
//   and consecutive sets with the same reps and weight become one entry
//   (4 × 6 at 80 kg, then 1 × 5 at 80 kg = two entries), so volume is kept.
// - The effort (RPE) is kept where it is one (effort.js), else left out: neither app asks for it.
// - Warm-up sets are kept as warm-ups (warmups.js), which count for nothing.
// - Hevy's supersets are kept (supersets.js); Strong's file doesn't have them.
// - A set with a time and neither repetitions nor a distance is a timed one (timed.js), up to MAX_HOLD: a longer
//   one is a treadmill.
// - Skipped, and counted for the preview: other sets without reps (cardio), Strong's "Rest Timer" rows and sets
//   with a negative weight (assisted exercises). A workout left with no
//   exercises is skipped too.
// - The workout type is guessed from its name (Push Day → push, Upper A →
//   other); for "other", the name is kept in the note.
import { fromDisplayWeight } from "./preferences.js"
import { effortField, parseRpe } from "./effort.js"
import { supersetField } from "./supersets.js"
import { timedField } from "./timed.js"
import { setFields } from "./warmups.js"
import { parseLocalDate } from "./stats.js"
import { t } from "./i18n.js"

const COLUMNS = {
  strong: {
    date: "date",
    title: "workout name",
    exercise: "exercise name",
    set: "set order",
    reps: "reps",
    weight: "weight",
    seconds: "seconds",
    distance: "distance",
    notes: "workout notes",
    setType: "set type",
    rpe: "rpe",
  },
  hevy: {
    date: "start_time",
    title: "title",
    exercise: "exercise_title",
    set: "set_index",
    reps: "reps",
    weightKg: "weight_kg",
    weightLbs: "weight_lbs",
    seconds: "duration_seconds",
    distance: "distance_km",
    notes: "description",
    setType: "set_type",
    rpe: "rpe",
    superset: "superset_id",
  },
}

const SIGNATURES = {
  strong: ["date", "exercise name", "set order", "reps", "weight"],
  hevy: ["title", "start_time", "exercise_title", "set_index", "reps"],
}

// "strong", "hevy" or null, from the header (any case).
export function detectForeignFormat(header) {
  const names = new Set(header.map((h) => h.trim().toLowerCase()))
  for (const [format, required] of Object.entries(SIGNATURES)) {
    if (required.every((name) => names.has(name))) {
      // Hevy needs at least one weight column.
      if (format === "hevy" && !names.has("weight_kg") && !names.has("weight_lbs")) continue
      return format
    }
  }
  return null
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
const pad = (n) => String(n).padStart(2, "0")

function isoDate(y, m, d) {
  const iso = `${y}-${pad(m)}-${pad(d)}`
  return parseLocalDate(iso) ? iso : null
}

// The calendar day of a workout's start, as YYYY-MM-DD, or null. Reads
// "2024-01-15 10:30:00" and ISO times (the date as written, without moving it
// to another time zone), Hevy's "30 Jun 2025, 19:56" and "Jan 15, 2024 10:30 AM".
// Numeric day/month orders (01/02/2024) are ambiguous and not read.
export function parseWorkoutDate(value) {
  const s = String(value ?? "").trim()
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]|$)/.exec(s)
  if (m) return isoDate(m[1], Number(m[2]), Number(m[3]))
  m = /^(\d{1,2}) ([A-Za-z]{3})[A-Za-z]* (\d{4})\b/.exec(s)
  // An unknown month name gives month 0, which isoDate rejects.
  if (m) return isoDate(m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]))
  m = /^([A-Za-z]{3})[A-Za-z]* (\d{1,2}), (\d{4})\b/.exec(s)
  if (m) return isoDate(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]))
  return null
}

const TYPE_WORDS = [
  ["fullbody", /full[\s-]?body|cel[éeý] t[ěe]lo/i],
  ["push", /\bpush|\bchest\b|\bprsa\b|\btlak/i],
  ["pull", /\bpull|\bback\b|\bz[áa]da\b|\btah/i],
  ["legs", /\blegs?\b|\bnohy\b|\blower\b/i],
  ["core", /\bcore\b|\babs\b|b[řr]icho/i],
]

// The app's workout type for a workout name; "other" when nothing matches.
export function workoutTypeFromName(name) {
  const s = String(name ?? "")
  return TYPE_WORDS.find(([, pattern]) => pattern.test(s))?.[0] ?? "other"
}

function number(value) {
  const s = String(value ?? "").trim().replace(",", ".")
  if (s === "") return 0
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null
}

function isWarmupRow(setOrder, setType) {
  const type = setType.trim().toLowerCase()
  return setOrder.trim().toUpperCase() === "W" || ["warm up", "warm-up", "warmup", "2"].includes(type)
}

const MAX_HOLD = 600 // seconds

// rows: [{ line, fields }] with the header first, as parseCsv returns them.
// weightUnit: "kg" or "lb", for Strong, whose file doesn't say (Hevy names the
// unit in its column). Returns { workouts, errors, skipped }.
export function foreignToWorkouts(rows, format, { weightUnit = "kg" } = {}) {
  const header = rows[0].fields.map((h) => h.trim().toLowerCase())
  const col = Object.fromEntries(Object.entries(COLUMNS[format]).map(([key, name]) => [key, header.indexOf(name)]))
  const get = (fields, key) => (col[key] >= 0 ? (fields[col[key]] ?? "") : "")
  const errors = []
  const skipped = { noReps: 0, restTimer: 0, assisted: 0, workouts: 0 }
  const byKey = new Map()

  for (const { line, fields } of rows.slice(1)) {
    const setOrder = get(fields, "set")
    if (/^rest timer$/i.test(setOrder.trim())) {
      skipped.restTimer++
      continue
    }
    const rawDate = get(fields, "date").trim()
    const title = get(fields, "title").trim()
    const name = get(fields, "exercise").trim()
    const date = parseWorkoutDate(rawDate)
    if (!date) {
      errors.push({ line, message: t("datum tréninku „{rawDate}“ neumím přečíst.", { rawDate }) })
      continue
    }
    if (!name) {
      errors.push({ line, message: t("chybí název cviku.") })
      continue
    }

    const reps = number(get(fields, "reps"))
    let weight
    if (format === "strong") {
      const w = number(get(fields, "weight"))
      weight = w === null ? null : fromDisplayWeight(w, weightUnit === "lb" ? "imperial" : "metric")
    } else {
      const kg = number(get(fields, "weightKg"))
      const lb = number(get(fields, "weightLbs"))
      if (kg === null || lb === null) weight = null
      else weight = kg !== 0 || col.weightLbs < 0 ? Math.round(kg * 100) / 100 : fromDisplayWeight(lb, "imperial")
    }
    if (reps === null || (reps !== 0 && !Number.isInteger(reps))) {
      errors.push({ line, message: t("opakování musí být celé číslo (je „{value}“).", { value: get(fields, "reps").trim() }) })
      continue
    }
    if (weight === null) {
      errors.push({ line, message: t("váha musí být číslo.") })
      continue
    }

    const key = `${rawDate}\u0000${title}`
    if (!byKey.has(key)) {
      byKey.set(key, { date, title, notes: get(fields, "notes").trim(), sets: new Map(), supersets: new Map() })
    }
    const workout = byKey.get(key)
    if (!workout.sets.has(name)) workout.sets.set(name, [])
    if (!workout.supersets.get(name)) workout.supersets.set(name, get(fields, "superset"))

    const seconds = Math.round(number(get(fields, "seconds")) ?? 0)
    const timed = reps === 0 && seconds >= 1 && seconds <= MAX_HOLD && number(get(fields, "distance")) === 0
    if (reps <= 0 && !timed) skipped.noReps++
    else if (weight < 0) skipped.assisted++
    else workout.sets.get(name).push({ reps: timed ? seconds : reps, timed, weight, warmup: isWarmupRow(setOrder, get(fields, "setType")), rpe: parseRpe(get(fields, "rpe")) ?? undefined })
  }

  const workouts = []
  for (const w of byKey.values()) {
    const exercises = []
    for (const [name, sets] of w.sets) {
      const runs = []
      for (const set of sets) {
        const last = runs.at(-1)
        if (last && last.reps === set.reps && last.timed === set.timed && last.weight === set.weight && last.warmup === set.warmup && last.rpe === set.rpe) last.count++
        else runs.push({ ...set, count: 1 })
      }
      for (const { count, warmup, reps, timed, weight, rpe } of runs) {
        exercises.push({ name, ...setFields(count, warmup), reps, weight, ...timedField({ timed }), ...(!warmup && effortField(rpe)), ...supersetField({ superset: w.supersets.get(name) }) })
      }
    }
    if (!exercises.length) {
      skipped.workouts++
      continue
    }
    const type = workoutTypeFromName(w.title)
    const note = type === "other" && w.title ? [w.title, w.notes].filter(Boolean).join(" – ") : w.notes
    workouts.push({ date: w.date, type, note, exercises })
  }
  return { workouts, errors, skipped }
}
