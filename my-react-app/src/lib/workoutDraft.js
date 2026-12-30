// src/lib/workoutDraft.js
// A new workout that isn't saved yet, kept in the browser (localStorage) so a reload,
// a phone dropping the background tab or an accidental close doesn't lose it.
// One draft per user; edits of saved workouts never use it. Pure functions that take
// the storage, so they can be tested; a storage that throws (full, blocked) is ignored.
import { groupExercises, setCount } from "./setLog"
import { isWarmup, setFields, setsIn } from "./warmups"
import { WORKOUT_TYPES } from "./workoutTypes"
import { effortField } from "./effort"
import { MAX_SECONDS, isTimed, timedField } from "./timed"
import { supersetField } from "./supersets"
import { toIsoDate } from "./adherence"
import { formatShortDate } from "./format"
import { getLanguage, t } from "./i18n.js"

// Entries of equal sets: an exercise whose sets all differ takes one for each.
export const MAX_DRAFT_EXERCISES = 200
const MAX_NAME = 100
const MAX_NOTE = 2000
const MAX_SETS_REPS = 100
const MAX_WEIGHT_KG = 1000

export const draftKey = (userId) => `fitness.workoutDraft.${userId}`

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const TYPES = new Set(WORKOUT_TYPES.map((t) => t.value))

// "2026-12-13" that is a real calendar day, else "".
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ""
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : ""
}

const wholeInRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max

function sanitizeExercises(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const out = []
  for (const ex of list) {
    if (out.length >= MAX_DRAFT_EXERCISES) break
    if (!ex || typeof ex !== "object") continue
    const name = typeof ex.name === "string" ? ex.name.trim().slice(0, MAX_NAME) : ""
    const warmup = isWarmup(ex)
    const sets = warmup ? setsIn(ex) : Number(ex.sets)
    const reps = Number(ex.reps)
    const weight = Number(ex.weight)
    if (!name || !wholeInRange(sets, 1, MAX_SETS_REPS) || !wholeInRange(reps, 1, isTimed(ex) ? MAX_SECONDS : MAX_SETS_REPS)) continue
    if (!Number.isFinite(weight) || weight < 0 || weight > MAX_WEIGHT_KG) continue
    // The form keys its list by id, so ids must be there and distinct.
    let id = Number.isFinite(ex.id) || (typeof ex.id === "string" && ex.id) ? ex.id : null
    if (id === null || seen.has(id)) id = Date.now() + Math.random()
    seen.add(id)
    out.push({ id, name, ...setFields(sets, warmup), reps, weight, ...timedField(ex), ...(!warmup && effortField(ex.rpe)), ...supersetField(ex) })
  }
  return out
}

// How many sets of each exercise are ticked off: { [id of its first entry]: 1..sets of all its entries }.
// Exercises without any are left out.
function sanitizeDone(value, exercises) {
  const done = {}
  if (!value || typeof value !== "object") return done
  for (const { entries } of groupExercises(exercises)) {
    const { id } = entries[0]
    const n = entries.reduce((sum, ex) => sum + (Object.hasOwn(value, ex.id) ? value[ex.id] : 0), 0)
    if (wholeInRange(n, 1, setCount(entries))) done[id] = n
  }
  return done
}

// { date, type, exercises, note, savedAt } or null when the value isn't a draft worth keeping
// (no exercise and no note).
export function sanitizeDraft(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const exercises = sanitizeExercises(value.exercises)
  const note = typeof value.note === "string" ? value.note.slice(0, MAX_NOTE) : ""
  if (!exercises.length && !note.trim()) return null
  const draft = {
    date: validDate(value.date),
    type: TYPES.has(value.type) ? value.type : "push",
    exercises,
    note,
    savedAt: typeof value.savedAt === "string" && !Number.isNaN(Date.parse(value.savedAt)) ? value.savedAt : null,
  }
  // Only the draft has it: a saved workout doesn't say which sets were ticked off.
  const done = sanitizeDone(value.done, exercises)
  if (Object.keys(done).length) draft.done = done
  // The id it is saved under. Kept with it, so a workout sent just before a reload isn't saved twice.
  if (typeof value.id === "string" && UUID.test(value.id)) draft.id = value.id
  return draft
}

export function loadDraft(storage, userId) {
  try {
    const raw = storage?.getItem(draftKey(userId))
    return sanitizeDraft(raw ? JSON.parse(raw) : null)
  } catch {
    return null
  }
}

// Stores the form's values; an empty form removes the draft. Returns what was stored, or null.
export function saveDraft(storage, userId, { date, type, exercises, note, done, id }, { at = new Date().toISOString() } = {}) {
  const draft = sanitizeDraft({ date, type, exercises, note, done, id, savedAt: at })
  try {
    if (draft) storage?.setItem(draftKey(userId), JSON.stringify(draft))
    else storage?.removeItem(draftKey(userId))
    return draft
  } catch {
    return null
  }
}

export function clearDraft(storage, userId) {
  try {
    storage?.removeItem(draftKey(userId))
  } catch {
    // The draft stays; the next save of the form replaces it.
  }
}

// "13. 12. ve 14:05" (Czech "ve" before 2–4, 12–14 and 20–23 hours: "ve 14:05", "v 9:30").
export function dayTimeText(at) {
  if (getLanguage() === "en") return `${formatShortDate(toIsoDate(at))} at ${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`
  const h = at.getHours()
  const prep = [2, 3, 4, 12, 13, 14, 20, 21, 22, 23].includes(h) ? "ve" : "v"
  return `${at.getDate()}. ${at.getMonth() + 1}. ${prep} ${h}:${String(at.getMinutes()).padStart(2, "0")}`
}

// "Neuložený trénink z 13. 12. ve 14:05 je zpátky."
export function draftRestoredText(savedAt) {
  const at = savedAt ? new Date(savedAt) : null
  if (!at || Number.isNaN(at.getTime())) return t("Neuložený trénink je zpátky.")
  return t("Neuložený trénink z {when} je zpátky.", { when: dayTimeText(at) })
}
