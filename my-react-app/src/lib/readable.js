// src/lib/readable.js
// Workouts from the account as the rest of the app may use them. The database takes any JSON, so one damaged exercise
// (an old version, another client, a hand in the table) must not take the whole app down.
// Pure functions, tested with Vitest.
import { isHelped } from "./assisted.js"

// What the row really says, for writing over exactly that version. As a symbol it stays when the object is spread and
// isn't in its JSON. A copy with something changed is a version of its own.
const STORED = Symbol("stored")
const PARTS = ["date", "type", "note", "exercises"]
export function asStored(workout) {
  const { row, read } = workout?.[STORED] ?? {}
  return row && PARTS.every((part) => workout[part] === read[part]) ? row : workout
}

const isText = (value) => typeof value === "string"
const isNumber = (value) => (typeof value === "number" && Number.isFinite(value)) || (isText(value) && value.trim() !== "" && Number.isFinite(Number(value)))
const NUMBERS = ["sets", "reps", "weight", "warmupSets", "rpe"]
const FINE = {
  id: (v) => isText(v) || typeof v === "number",
  timed: (v) => typeof v === "boolean",
  superset: (v) => isText(v) || typeof v === "number",
}

// Before the app knew help (lib/assisted.js), "Pull-up (Assisted)" with 20 kg was written as a weight. The name says what it was.
const isOldHelp = (ex) => Number(ex.weight) > 0 && isHelped(ex.name)

const isFine = (ex) =>
  isText(ex.name) &&
  !isOldHelp(ex) &&
  NUMBERS.every((key) => ex[key] == null || ex[key] === "" || isNumber(ex[key])) &&
  Object.entries(FINE).every(([key, check]) => ex[key] == null || check(ex[key]))

// The exercise without what can't be read, or null when it has no name at all.
function readableExercise(ex) {
  if (!ex || typeof ex !== "object" || Array.isArray(ex)) return null
  if (isFine(ex)) return ex
  if (!isText(ex.name) && typeof ex.name !== "number") return null
  const read = { ...ex, name: String(ex.name) }
  for (const key of NUMBERS) if (read[key] != null && !isNumber(read[key])) delete read[key]
  for (const [key, check] of Object.entries(FINE)) if (read[key] != null && !check(read[key])) delete read[key]
  if (isOldHelp(read)) read.weight = -Number(read.weight)
  return read
}

// The same object when there is nothing to repair, which is nearly always.
export function readableWorkout(workout) {
  const { date, type, note, exercises } = workout
  const list = Array.isArray(exercises) ? exercises : []
  const read = list.map(readableExercise).filter(Boolean)
  const same = read.length === list.length && read.every((ex, i) => ex === list[i])
  if (same && (exercises == null || Array.isArray(exercises)) && [date, type, note].every((v) => v == null || isText(v))) return workout
  const text = (value) => (isText(value) ? value : "")
  const parts = { date: text(date), type: text(type), note: text(note), exercises: same ? list : read }
  return { ...workout, ...parts, [STORED]: { row: asStored(workout), read: parts } }
}
