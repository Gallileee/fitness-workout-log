// src/lib/csvImport.js
// Reads a CSV file into workouts: the app's own export (see csvExport.js),
// also after it was opened and saved in Excel or Google Sheets, or an export
// from Strong or Hevy (see foreignImport.js). Pure functions, tested with
// Vitest; the file picker and the preview are in Settings.
//
// The import is all or nothing: if any row is wrong, nothing is imported and
// the errors name the line, so the owner can fix the file and try again.
// Workouts that are already in the account (same date, type and working sets) are
// skipped, so importing the same file twice doesn't double the history.
import { CSV_COLUMNS, EFFORT_COLUMN, SECONDS_COLUMN, SUPERSET_COLUMN, WARMUP_COLUMN } from "./csvExport.js"
import { isAssisted, isHelped } from "./assisted.js"
import { effortField, parseRpe } from "./effort.js"
import { supersetField } from "./supersets.js"
import { MAX_SECONDS, isTimed, timedField } from "./timed.js"
import { setFields, workingEntries } from "./warmups.js"
import { parseLocalDate } from "./stats.js"
import { WORKOUT_TYPES } from "./workoutTypes.js"
import { detectForeignFormat, foreignToWorkouts } from "./foreignImport.js"
import { plural, t } from "./i18n.js"

// Strong and Hevy write one row per set, so a few years of history is a few MB.
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
export const MAX_IMPORT_WORKOUTS = 2000
// More than this many errors are summarised, so a wrong file doesn't flood the page.
export const MAX_REPORTED_ERRORS = 5

const TYPES = new Set(WORKOUT_TYPES.map((t) => t.value))

// Splits CSV text into rows of fields (RFC 4180): quoted fields may contain the
// delimiter, line breaks and doubled quotes; lines end in CRLF or LF. Each row
// remembers the line it starts on, for error messages. Throws on a quote that
// is never closed.
export function parseCsv(text, delimiter = ",") {
  const rows = []
  let row = []
  let field = ""
  let quoted = false
  let line = 1
  let rowLine = 1
  let i = 0
  const s = String(text ?? "").replace(/^\uFEFF/, "")

  const endField = () => {
    row.push(field)
    field = ""
  }
  const endRow = () => {
    endField()
    // A blank line (one empty field) is not a row.
    if (!(row.length === 1 && row[0] === "")) rows.push({ line: rowLine, fields: row })
    row = []
  }

  while (i < s.length) {
    const c = s[i]
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        quoted = false
      } else {
        if (c === "\n") line++
        field += c
      }
      i++
      continue
    }
    if (c === '"' && field === "") {
      quoted = true
    } else if (c === delimiter) {
      endField()
    } else if (c === "\r" && s[i + 1] === "\n") {
      // CRLF: the \n ends the row on the next step.
    } else if (c === "\n" || c === "\r") {
      endRow()
      line++
      rowLine = line
    } else {
      field += c
    }
    i++
  }
  if (quoted) throw new Error(t("Řádek {line}: uvozovky nejsou uzavřené.", { line: rowLine }))
  if (field !== "" || row.length) endRow()
  return rows
}

// Excel in a Czech locale saves CSV with semicolons; the header tells which one it is.
export function detectDelimiter(text) {
  const header = String(text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0]
  const count = (ch) => header.split(ch).length - 1
  return count(";") > count(",") ? ";" : ","
}

// The export puts an apostrophe before cells a spreadsheet would run as a
// formula; this takes it off again.
function unescapeText(value) {
  const s = value.trim()
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s
}

// A number cell, also with a decimal comma (87,5) as a Czech spreadsheet saves it.
function parseNumber(value) {
  const s = value.trim().replace(",", ".")
  if (s === "" || !/^-?\d+(\.\d+)?$/.test(s)) return null
  return Number(s)
}

function exerciseFrom(fields, col, errors, line) {
  const name = unescapeText(fields[col.exercise] ?? "")
  const raw = { sets: fields[col.sets] ?? "", reps: fields[col.reps] ?? "", weight: fields[col.weight_kg] ?? "" }
  if (!name) {
    if (raw.sets.trim() || raw.reps.trim() || raw.weight.trim()) errors.push({ line, message: t("chybí název cviku.") })
    return null
  }
  // A warm-up row has its number of sets in its own column and 0 (or nothing) under sets.
  const warmupText = (fields[col[WARMUP_COLUMN]] ?? "").trim()
  const warmupSets = warmupText === "" ? 0 : parseNumber(warmupText)
  if (!Number.isInteger(warmupSets) || warmupSets < 0) {
    errors.push({ line, message: t("rozcvičovací série musí být celé číslo od 0 (je „{value}“).", { value: warmupText }) })
    return null
  }
  const plainSets = raw.sets.trim() === "" && warmupSets ? 0 : parseNumber(raw.sets)
  if (warmupSets && plainSets) {
    errors.push({ line, message: t("řádek má série i rozcvičovací série, rozděl ho na dva.") })
    return null
  }
  const sets = plainSets === null ? null : warmupSets || plainSets
  // A timed set has its seconds in their own column and nothing (or 0) under reps.
  const secondsText = (fields[col[SECONDS_COLUMN]] ?? "").trim()
  const seconds = secondsText === "" ? 0 : parseNumber(secondsText)
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_SECONDS) {
    errors.push({ line, message: t("sekundy musí být celé číslo od 0 do {max} (je „{value}“).", { max: MAX_SECONDS, value: secondsText }) })
    return null
  }
  const plainReps = raw.reps.trim() === "" && seconds ? 0 : parseNumber(raw.reps)
  if (seconds && plainReps) {
    errors.push({ line, message: t("řádek má opakování i sekundy, nech jen jedno.") })
    return null
  }
  const reps = seconds || plainReps
  const weight = parseNumber(raw.weight)
  const effortText = (fields[col[EFFORT_COLUMN]] ?? "").trim()
  const rpe = parseRpe(effortText)
  if (!Number.isInteger(sets) || sets < 1) errors.push({ line, message: t("série musí být celé číslo od 1 (je „{value}“).", { value: raw.sets }) })
  else if (!Number.isInteger(reps) || reps < 1) errors.push({ line, message: t("opakování musí být celé číslo od 1 (je „{value}“).", { value: raw.reps }) })
  else if (weight === null) errors.push({ line, message: t("váha musí být číslo v kg (je „{value}“).", { value: raw.weight }) })
  else if (rpe === null) errors.push({ line, message: t("rpe musí být číslo od 1 do 10 po polovinách (je „{value}“).", { value: effortText }) })
  else return { name, ...setFields(sets, warmupSets > 0), reps, weight, ...timedField({ timed: seconds > 0 }), ...(!warmupSets && effortField(rpe)), ...supersetField({ superset: fields[col[SUPERSET_COLUMN]] }) }
  return null
}

// Parses the CSV text into { workouts, errors, format, skipped }. format is
// "app", "strong" or "hevy" (null when the file isn't one of them); skipped
// counts what a Strong or Hevy file had that the app doesn't store (see
// foreignImport.js). weightUnit ("kg" or "lb") is the unit of a Strong file.
// Workouts come back oldest first, each as { date, type, note, exercises },
// without ids.
export function csvToWorkouts(text, { weightUnit = "kg" } = {}) {
  let rows
  try {
    rows = parseCsv(text, detectDelimiter(text))
  } catch (err) {
    return result([], [{ line: null, message: err.message }])
  }
  if (!rows.length) return result([], [{ line: null, message: t("Soubor je prázdný.") }])

  const header = rows[0].fields.map((h) => h.trim().toLowerCase())
  const foreign = detectForeignFormat(header)
  if (foreign) {
    const { workouts, errors, skipped } = foreignToWorkouts(rows, foreign, { weightUnit })
    return result(workouts, errors, foreign, skipped)
  }
  const missing = CSV_COLUMNS.filter((c) => !header.includes(c))
  if (missing.length) {
    return result([], [
      {
        line: 1,
        message: t("chybí sloupce {columns}. Importovat jde soubor z „Stáhnout CSV“, ze Strongu nebo z Hevy.", { columns: missing.join(", ") }),
      },
    ])
  }
  return result(...appRowsToWorkouts(rows, header), "app")
}

// The limits and the order shared by every format; with errors, no workouts.
function result(workouts, errors, format = null, skipped = null) {
  if (!errors.length && workouts.length > MAX_IMPORT_WORKOUTS) {
    errors = [{ line: null, message: t("Soubor má {n} tréninků; najednou jde importovat nejvýš {most}.", { n: workouts.length, most: MAX_IMPORT_WORKOUTS }) }]
  }
  if (!errors.length && !workouts.length) errors = [{ line: null, message: t("V souboru nejsou žádné tréninky.") }]
  if (errors.length) return { workouts: [], errors, format, skipped }
  const sorted = [...workouts].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { workouts: sorted, errors, format, skipped }
}

// The app's own export: consecutive rows with the same date, type and note are
// one workout, as the export writes them.
function appRowsToWorkouts(rows, header) {
  const errors = []
  const col = Object.fromEntries([...CSV_COLUMNS, WARMUP_COLUMN, EFFORT_COLUMN, SUPERSET_COLUMN, SECONDS_COLUMN].map((c) => [c, header.indexOf(c)]))

  const workouts = []
  let current = null
  let currentKey = null
  for (const { line, fields } of rows.slice(1)) {
    const date = (fields[col.date] ?? "").trim()
    const type = (fields[col.workout_type] ?? "").trim().toLowerCase()
    const note = unescapeText(fields[col.note] ?? "")
    const before = errors.length
    if (!parseLocalDate(date)) errors.push({ line, message: t("datum musí být RRRR-MM-DD (je „{date}“).", { date }) })
    if (!TYPES.has(type)) errors.push({ line, message: t("neznámý typ tréninku „{type}“.", { type }) })
    const exercise = exerciseFrom(fields, col, errors, line)
    if (errors.length > before) continue

    const key = JSON.stringify([date, type, note])
    if (key !== currentKey) {
      current = { date, type, note, exercises: [] }
      currentKey = key
      workouts.push(current)
    }
    if (exercise) current.exercises.push(exercise)
  }
  return [workouts, errors]
}

// What makes two workouts the same for the import: date, type and the working
// sets in order (name, sets, reps, weight). The note doesn't count, so a
// workout whose note was edited later isn't imported again. Neither do
// warm-ups: an earlier version left them out of a Strong or Hevy file, and the
// same file must not add its whole history again. The same goes for timed and assisted sets. A workout with nothing else
// is compared by them.
export function workoutSignature(workout) {
  const all = workout?.exercises || []
  const working = workingEntries(all).filter((ex) => !isTimed(ex) && !isAssisted(ex) && !isHelped(ex?.name))
  const exercises = []
  for (const ex of working.length ? working : all) {
    const [name, sets, reps, weight] = [String(ex?.name ?? "").trim(), Number(ex?.sets), isTimed(ex) ? `${ex.reps} s` : Number(ex?.reps), isHelped(ex?.name) ? Math.abs(Number(ex?.weight)) : Number(ex?.weight)]
    const last = exercises.at(-1)
    // A warm-up between equal sets splits them into two entries.
    if (working.length && last && last[0] === name && last[2] === reps && last[3] === weight) last[1] += sets
    else exercises.push(working.length ? [name, sets, reps, weight] : [name, sets, reps, weight, Number(ex?.warmupSets)])
  }
  return JSON.stringify([workout?.date ?? "", workout?.type ?? "", exercises])
}

// Splits the parsed workouts into the new ones and those already in the
// account (or repeated in the file itself).
export function planImport(parsed, existing) {
  const seen = new Set((existing || []).map(workoutSignature))
  const fresh = []
  let duplicates = 0
  for (const workout of parsed) {
    const signature = workoutSignature(workout)
    if (seen.has(signature)) {
      duplicates++
    } else {
      seen.add(signature)
      fresh.push(workout)
    }
  }
  return { fresh, duplicates }
}

// "Řádek 4: …" or just the message for errors about the whole file; with more
// than MAX_REPORTED_ERRORS, the rest is counted.
export function formatImportErrors(errors) {
  const shown = errors.slice(0, MAX_REPORTED_ERRORS).map((e) => (e.line ? `${t("Řádek {line}", { line: e.line })}: ${e.message}` : e.message))
  const rest = errors.length - shown.length
  if (rest > 0) shown.push(plural(rest, "… a {n} další chyba.", "… a {n} další chyby.", "… a {n} dalších chyb."))
  return shown
}
