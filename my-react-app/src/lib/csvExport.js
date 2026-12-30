// src/lib/csvExport.js
// Turns the workout list into a CSV file the owner can keep or open in a
// spreadsheet. Pure functions, tested with Vitest; the download itself is in
// Settings.
//
// Format (RFC 4180): comma separated, CRLF line endings, fields quoted only
// when they contain a separator, a quote or a line break. In Czech it is separated by semicolons and has
// decimal commas: a Czech Excel puts anything else into one column, and reads 8.5 as the 8th of May. One row per exercise
// entry (the app stores sets × reps × weight, not single sets), oldest first.
// A workout without exercises still gets one row, so its date and note aren't
// lost. Warm-ups are rows with 0 sets and their number in the last column, so a
// sum of sets × reps × weight leaves them out, and a version of the app that
// doesn't know the column refuses the row instead of counting it. Weight is always in kg, as stored, whatever unit the app displays.
import { effortField } from "./effort.js"
import { getLanguage } from "./i18n.js"
import { groupExercises } from "./setLog.js"
import { supersetLabels } from "./supersets.js"
import { isTimed } from "./timed.js"
import { isWarmup, setsIn } from "./warmups.js"
import { parseLocalDate } from "./stats.js"

// What a file to import must have; exports from before warm-ups end here.
export const CSV_COLUMNS = ["date", "workout_type", "exercise", "sets", "reps", "weight_kg", "note"]
export const WARMUP_COLUMN = "warmup_sets"
export const EFFORT_COLUMN = "rpe" // lib/effort.js
export const SECONDS_COLUMN = "seconds" // lib/timed.js: instead of the repetitions
export const SUPERSET_COLUMN = "superset" // lib/supersets.js: "A" at the exercises of the first one of a workout

// A text cell starting with one of these is run as a formula by Excel,
// LibreOffice and Google Sheets ("CSV injection", see OWASP). Exercise names
// and notes are typed by the user, so such cells get a leading apostrophe.
const FORMULA_START = /^[=+\-@\t\r]/

export function escapeCsvField(value, { text = true } = {}) {
  let s = value == null ? "" : String(value)
  if (text && FORMULA_START.test(s)) s = `'${s}`
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const SEPARATORS = { cs: { field: ";", decimal: "," }, en: { field: ",", decimal: "." } }

// A number cell: finite numbers with a dot, anything else empty.
function numberField(value) {
  if (value === "" || value == null) return ""
  const n = Number(value)
  return Number.isFinite(n) ? String(n) : ""
}

function workoutRows(workout) {
  const date = parseLocalDate(workout?.date) ? workout.date : ""
  const common = { date, type: workout?.type || "", note: workout?.note || "" }
  const exercises = (workout?.exercises || []).filter(Boolean)
  if (!exercises.length) return [[common.date, common.type, "", "", "", "", common.note, "", "", "", ""]]
  const groups = groupExercises(exercises)
  const labels = supersetLabels(groups)
  return groups.flatMap((group, i) => group.entries.map((ex) => [
    common.date,
    common.type,
    ex.name || "",
    numberField(ex.sets),
    isTimed(ex) ? "" : numberField(ex.reps),
    numberField(ex.weight),
    common.note,
    isWarmup(ex) ? numberField(setsIn(ex)) : "",
    numberField(effortField(ex.rpe).rpe),
    (labels[i] ?? "").charAt(0),
    isTimed(ex) ? numberField(ex.reps) : "",
  ]))
}

// Columns 3–5 (sets, reps, weight) 7 (warm-up sets) , 8 (effort) and 10 (seconds) are numbers; the rest is text.
const NUMBER_COLUMNS = new Set([3, 4, 5, 7, 8, 10])

// language: whose spreadsheet it is for. The import reads both.
export function workoutsToCsv(workouts, { language = getLanguage() } = {}) {
  const { field, decimal } = SEPARATORS[language]
  // Oldest first; workouts without a valid date go last, in their original order.
  const sorted = [...(workouts || [])].sort((a, b) => {
    const da = parseLocalDate(a?.date) ? a.date : "￿"
    const db = parseLocalDate(b?.date) ? b.date : "￿"
    return da < db ? -1 : da > db ? 1 : 0
  })
  const lines = [[...CSV_COLUMNS, WARMUP_COLUMN, EFFORT_COLUMN, SUPERSET_COLUMN, SECONDS_COLUMN].join(field)]
  for (const workout of sorted) {
    for (const row of workoutRows(workout)) {
      lines.push(row.map((cell, i) => (NUMBER_COLUMNS.has(i) ? cell.replace(".", decimal) : escapeCsvField(cell))).join(field))
    }
  }
  return lines.join("\r\n") + "\r\n"
}

// "workouts-2026-11-02.csv", using the local date.
export function exportFileName(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0")
  return `workouts-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`
}

// The file contents as a Blob. The byte order mark makes Excel read the file
// as UTF-8, so Czech characters in notes show correctly.
export function csvBlob(csv) {
  return new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" })
}
