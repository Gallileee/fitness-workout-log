// src/lib/pendingWorkouts.js
// New workouts saved while there was no connection, kept in the browser (localStorage) until
// they can be sent. Each has the id it will have in the database (made in the browser), so
// sending one twice can't make two rows. Pure functions that take the storage, so they can be
// tested; a storage that throws (full, blocked) is ignored.
import { sanitizeDraft } from "./workoutDraft"

export const MAX_PENDING = 20

export const pendingKey = (userId) => `fitness.pendingWorkouts.${userId}`

// The messages browsers and Node give when a request never reached the server
// (Chrome, Firefox, Safari, Node's fetch). supabase-js passes them on as the error's message.
const NETWORK_MESSAGES = /failed to fetch|networkerror|load failed|fetch failed/i

// True when saving failed for lack of a connection, not because the server refused it.
export function isNetworkError(err, nav = globalThis.navigator) {
  if (nav && nav.onLine === false) return true
  return NETWORK_MESSAGES.test(String(err?.message ?? ""))
}

function sanitizePending(value) {
  if (!value || typeof value !== "object") return null
  if (typeof value.id !== "string" || !value.id) return null
  const workout = sanitizeDraft(value)
  if (!workout || !workout.date) return null
  const queuedAt = typeof value.queuedAt === "string" && !Number.isNaN(Date.parse(value.queuedAt)) ? value.queuedAt : null
  return { id: value.id, date: workout.date, type: workout.type, exercises: workout.exercises, note: workout.note, queuedAt }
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
// workout, or null when it isn't one or the storage can't keep it.
export function addPending(storage, userId, workout, { at = new Date().toISOString() } = {}) {
  const item = sanitizePending({ ...workout, queuedAt: at })
  if (!item) return null
  try {
    const rest = loadPending(storage, userId).filter((w) => w.id !== item.id)
    store(storage, userId, [item, ...rest].slice(0, MAX_PENDING))
    return item
  } catch {
    return null
  }
}

// The columns of a queued workout, without the time it was queued.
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
  if (count === 1) return "1 trénink čeká na připojení."
  if (count >= 2 && count <= 4) return `${count} tréninky čekají na připojení.`
  return `${count} tréninků čeká na připojení.`
}
