// src/lib/deviceCopy.js
// A copy of the account's workouts, weekly plan, plan history and templates in the browser
// (localStorage), so the last loaded ones are there with no signal and at once when the app
// opens. One key per user and part. It is only a copy: signing out removes it, and a storage
// that throws (full, blocked) or holds something else means there is none.
import { parseLocalDate } from "./stats.js"
import { normalizeTemplate } from "./templates.js"
import { normalizeWeeklyPlan } from "./weeklyPlan.js"

const PREFIX = "fitness.deviceCopy."
// Browsers allow about 5 million characters for everything; the queue of unsent workouts
// needs its part too. A workout takes a few hundred.
export const MAX_WORKOUTS_CHARS = 1_500_000

export const copyKey = (userId, part) => `${PREFIX}${userId}.${part}`

function read(storage, userId, part) {
  try {
    return JSON.parse(storage?.getItem(copyKey(userId, part)) ?? "null")
  } catch {
    return null
  }
}

// An old copy would show data that has changed since, so when the new one can't be kept, none is.
function write(storage, userId, part, text) {
  try {
    storage?.setItem(copyKey(userId, part), text)
    return Boolean(storage)
  } catch {
    try {
      storage.removeItem(copyKey(userId, part))
    } catch {
      // Blocked storage: there is nothing to remove either.
    }
    return false
  }
}

const isText = (value) => value == null || typeof value === "string"
const isWorkout = (w) =>
  Boolean(w) &&
  typeof w === "object" &&
  ((typeof w.id === "string" && w.id !== "") || Number.isFinite(w.id)) &&
  [w.date, w.type, w.note].every(isText) &&
  (w.exercises == null || (Array.isArray(w.exercises) && w.exercises.every((ex) => ex && typeof ex === "object")))

// workouts: the account's rows. They are kept as they came: an edit made offline is later
// compared with the account's version, which must be exact. at: when they were loaded.
// Past the limit the oldest are left out.
export function saveWorkoutsCopy(storage, userId, { workouts, at, partial = false }, { maxChars = MAX_WORKOUTS_CHARS } = {}) {
  const newestFirst = [...workouts].sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")))
  const rows = []
  let size = 0
  for (const { id, date, type, exercises, note } of newestFirst) {
    const row = JSON.stringify({ id, date, type, exercises, note })
    size += row.length + 1
    if (size > maxChars) break
    rows.push(row)
  }
  const left = partial || rows.length < workouts.length
  return write(storage, userId, "workouts", `{"at":${JSON.stringify(at)},"partial":${left},"workouts":[${rows.join(",")}]}`)
}

// Applies a change that reached the account to the stored copy, not to this tab's list: another tab
// may have stored a newer one. Without a copy there is nothing to change.
export function changeWorkoutsCopy(storage, userId, update) {
  const copy = loadWorkoutsCopy(storage, userId)
  if (copy) saveWorkoutsCopy(storage, userId, { ...copy, workouts: update(copy.workouts) })
}

export function changeTemplatesCopy(storage, userId, update) {
  const templates = loadTemplatesCopy(storage, userId)
  if (templates) saveTemplatesCopy(storage, userId, update(templates))
}

// { workouts, at, partial } or null. partial: the oldest workouts didn't fit.
export function loadWorkoutsCopy(storage, userId) {
  const copy = read(storage, userId, "workouts")
  if (!Array.isArray(copy?.workouts) || typeof copy.at !== "string" || Number.isNaN(Date.parse(copy.at))) return null
  const workouts = copy.workouts.filter(isWorkout).map((w) => ({ ...w, user_id: userId }))
  return { workouts, at: copy.at, partial: copy.partial === true }
}

export const savePlanCopy = (storage, userId, plan) => write(storage, userId, "plan", JSON.stringify(plan))

export function loadPlanCopy(storage, userId) {
  const plan = read(storage, userId, "plan")
  return Array.isArray(plan) ? normalizeWeeklyPlan(plan) : null
}

export const saveHistoryCopy = (storage, userId, history) => write(storage, userId, "history", JSON.stringify(history))

export function loadHistoryCopy(storage, userId) {
  const history = read(storage, userId, "history")
  if (!Array.isArray(history)) return []
  return history
    .filter((entry) => parseLocalDate(entry?.weekStart))
    .map(({ weekStart, plan }) => ({ weekStart, plan: normalizeWeeklyPlan(plan) }))
}

export const saveTemplatesCopy = (storage, userId, templates) => write(storage, userId, "templates", JSON.stringify(templates))

export function loadTemplatesCopy(storage, userId) {
  const templates = read(storage, userId, "templates")
  return Array.isArray(templates) ? templates.map(normalizeTemplate).filter(Boolean) : null
}

// Removes the copies of every user: the device may be shared.
export function clearCopies(storage) {
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i))
    keys.filter((key) => key?.startsWith(PREFIX)).forEach((key) => storage.removeItem(key))
  } catch {
    // No storage, no copies.
  }
}
