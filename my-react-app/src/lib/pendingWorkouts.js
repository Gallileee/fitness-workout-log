// src/lib/pendingWorkouts.js
// New workouts saved while there was no connection, kept in the browser (localStorage) until
// they can be sent. Each has the id it will have in the database (made in the browser), so
// sending one twice can't make two rows. One that was never sent is marked `unsent`: only that
// one can be changed right here; for the others see pendingChanges.js, which also keeps new workouts
// with warm-ups. Pure functions that take the storage, so they can be
// tested; a storage that throws (full, blocked) is ignored.
import { sanitizeDraft } from "./workoutDraft"
import { t } from "./i18n.js"

export const MAX_PENDING = 20
const MAX_REFUSAL = 300

export const pendingKey = (userId) => `fitness.pendingWorkouts.${userId}`

// The messages browsers and Node give when a request never reached the server
// (Chrome, Firefox, Safari, Node's fetch). supabase-js passes them on as the error's message.
const NETWORK_MESSAGES = /failed to fetch|networkerror|load failed|fetch failed/i

// True when saving failed for lack of a connection, not because the server refused it.
export function isNetworkError(err, nav = globalThis.navigator) {
  if (nav && nav.onLine === false) return true
  return NETWORK_MESSAGES.test(String(err?.message ?? ""))
}

// The server got the workout and won't take it as it is. Sending it again won't help, unlike
// after an expired sign-in (401), too many requests (429) or a fault on the server (5xx).
export const isRefusal = (status) => [400, 403, 409, 413, 422].includes(status)

function sanitizePending(value) {
  if (!value || typeof value !== "object") return null
  if (typeof value.id !== "string" || !value.id) return null
  const workout = sanitizeDraft(value)
  if (!workout || !workout.date) return null
  const queuedAt = typeof value.queuedAt === "string" && !Number.isNaN(Date.parse(value.queuedAt)) ? value.queuedAt : null
  const item = { id: value.id, date: workout.date, type: workout.type, exercises: workout.exercises, note: workout.note, queuedAt }
  const refusal = typeof value.refusal === "string" ? value.refusal.trim().slice(0, MAX_REFUSAL) : ""
  if (refusal) item.refusal = refusal
  if (value.unsent === true) item.unsent = true
  return item
}

export function loadPending(storage, userId) {
  try {
    const raw = storage?.getItem(pendingKey(userId))
    const list = raw ? JSON.parse(raw) : []
    if (!Array.isArray(list)) return []
    return list.map(sanitizePending).filter(Boolean).slice(0, MAX_PENDING)
  } catch {
    return []
  }
}

function store(storage, userId, list) {
  if (list.length) storage?.setItem(pendingKey(userId), JSON.stringify(list))
  else storage?.removeItem(pendingKey(userId))
}

// Puts a workout first in the queue (replacing one with the same id). Returns the stored
// workout, or null when it isn't one, the queue is full or the storage can't keep it.
// unsent: no request with it has left the browser.
export function addPending(storage, userId, workout, { at = new Date().toISOString(), unsent = false } = {}) {
  const item = sanitizePending({ ...workout, queuedAt: at, unsent })
  if (!item) return null
  try {
    const rest = loadPending(storage, userId).filter((w) => w.id !== item.id)
    if (rest.length >= MAX_PENDING) return null
    store(storage, userId, [item, ...rest])
    return item
  } catch {
    return null
  }
}

// Remembers why the server refused a queued workout.
export function markRefused(storage, userId, id, message) {
  try {
    const list = loadPending(storage, userId)
    store(storage, userId, list.map((w) => (w.id === id ? { ...w, refusal: message } : w)))
  } catch {
    // Only the reason is lost; it comes back with the next attempt.
  }
}

// It is about to be sent, so from now on it may be in the account. Throws when the storage
// can't remember that: then it mustn't be sent.
export function markPendingSending(storage, userId, id) {
  store(storage, userId, loadPending(storage, userId).map((w) => (w.id === id ? { ...pendingRow(w), queuedAt: w.queuedAt } : w)))
}

// Changes a workout that isn't in the account, keeping its place in the queue.
export function replacePending(storage, userId, id, version, { at } = {}) {
  const list = loadPending(storage, userId)
  const old = list.find((w) => w.id === id)
  if (!old) return addPending(storage, userId, { ...version, id }, { at, unsent: true })
  const item = sanitizePending({ ...version, id, queuedAt: old.queuedAt, unsent: true })
  if (!item) return null
  try {
    store(storage, userId, list.map((w) => (w === old ? item : w)))
    return item
  } catch {
    return null
  }
}

// The columns of a queued workout, without the queue's own fields.
export const pendingRow = ({ id, date, type, exercises, note }) => ({ id, date, type, exercises, note })

// Removes a sent workout; returns the rest of the queue.
export function removePending(storage, userId, id) {
  const rest = loadPending(storage, userId).filter((w) => w.id !== id)
  try {
    store(storage, userId, rest)
  } catch {
    // It stays queued; sending it again does nothing, since its id is already in the database.
  }
  return rest
}

// "1 trénink čeká na připojení." / "3 tréninky čekají …" / "5 tréninků čeká …"
export function pendingText(count) {
  if (count === 1) return t("1 trénink čeká na připojení.")
  if (count >= 2 && count <= 4) return t("{count} tréninky čekají na připojení.", { count })
  return t("{count} tréninků čeká na připojení.", { count })
}

// "1 trénink server odmítl." / "3 tréninky server odmítl." / "5 tréninků server odmítl."
export function refusedText(count) {
  const noun = count === 1 ? t("trénink") : count >= 2 && count <= 4 ? t("tréninky") : t("tréninků")
  return t("{count} {noun} server odmítl.", { count, noun })
}
