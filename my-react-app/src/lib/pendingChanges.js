// src/lib/pendingChanges.js
// Edits and deletions of saved workouts that couldn't be sent yet, kept in the browser
// (localStorage) next to the queue of new workouts (pendingWorkouts.js). One per workout:
//
//   { id, base, known, next, before?, queuedAt, refusal?, conflict? }
//
//   base      the version in the account that the lifter changed (null: none, a new workout)
//   known     other versions that may be in the account and may be replaced: ones sent without
//             getting an answer, and one the lifter has seen and decided to replace
//   next      the version to save, null to delete the workout
//   before    for a deletion, the version it was deleted from (undoing goes back to it)
//   refusal   why the server refused it
//   conflict  { theirs, local?, returned? }: the account has (or, local, another tab queued) a version
//             the lifter hasn't seen, or (returned) one they deleted and a late request brought back
//             (lateSends.js). Nothing is sent until they pick one.
//
// A version is { date, type, exercises, note }; null stands for "not there". They are stored as
// they came, not cleaned up like a draft: a comparison with the account must be exact, and an
// edit must not lose an exercise that today's form wouldn't accept.
//
// These have their own storage key because earlier releases take everything under the other one
// for new workouts, and would drop an edit as a duplicate of the workout it changes.
//
// A new workout with warm-ups (warmups.js) waits here as well, as a change from nothing: an earlier
// release open in another tab cleans up the queue of new workouts before it sends it, and would
// take the warm-ups out, or drop a workout with nothing else. This one it sends as it is.
import { asStored } from "./readable.js"
import { hasWarmups } from "./warmups"
import { loadPending, pendingRow, replacePending, removePending } from "./pendingWorkouts"
import { plural, t } from "./i18n.js"

export const MAX_CHANGES = 50
const MAX_KNOWN = 6
const MAX_REFUSAL = 300

export const changesKey = (userId) => `fitness.pendingChanges.${userId}`

export function versionOf(workout) {
  if (!workout) return null
  const { date, type, exercises, note } = asStored(workout)
  return { date: date ?? null, type: type ?? null, exercises: exercises ?? null, note: note ?? null }
}

// The database (jsonb) returns the keys of an exercise in its own order.
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]))
}

export const fingerprint = (version) =>
  version && JSON.stringify([version.date ?? null, version.type ?? null, version.note || "", sortKeys(version.exercises ?? [])])

export const sameVersion = (a, b) => fingerprint(a ?? null) === fingerprint(b ?? null)

// Whether the change may be written over this version.
export const mayReplace = (change, version) => [change.base, ...change.known].some((v) => sameVersion(v, version))

const sameId = (a, b) => String(a) === String(b)
const isVersion = (v) =>
  v === null ||
  (Boolean(v) &&
    typeof v === "object" &&
    [v.date, v.type, v.note].every((field) => field == null || typeof field === "string") &&
    (v.exercises == null || (Array.isArray(v.exercises) && v.exercises.every((ex) => ex && typeof ex === "object"))))

// One that is only compared or shown may be damaged in the account too (lib/readable.js); without it the change would be lost.
const isStored = (v) => v === null || (typeof v === "object" && !Array.isArray(v))

function readChange(value) {
  if (!value || typeof value !== "object" || !["string", "number"].includes(typeof value.id) || value.id === "") return null
  const { id, base, known, next, before, queuedAt, refusal, conflict } = value
  if (!isStored(base) || !isVersion(next) || !Array.isArray(known) || !known.every(isStored)) return null
  const change = { id, base, known, next, queuedAt: typeof queuedAt === "string" ? queuedAt : "" }
  if (before && isStored(before)) change.before = before
  if (typeof refusal === "string" && refusal) change.refusal = refusal
  if (conflict && typeof conflict === "object" && isStored(conflict.theirs)) change.conflict = conflict
  return change
}

export function loadChanges(storage, userId) {
  try {
    const list = JSON.parse(storage?.getItem(changesKey(userId)) ?? "[]")
    return Array.isArray(list) ? list.map(readChange).filter(Boolean) : []
  } catch {
    return []
  }
}

const findChange = (storage, userId, id) => loadChanges(storage, userId).find((c) => sameId(c.id, id))

// Puts `change` in place of the stored one with its id, or removes that one (null).
// Throws when the storage can't keep it.
function store(storage, userId, id, change) {
  if (!storage) throw new Error("no storage")
  const list = loadChanges(storage, userId)
  const at = list.findIndex((c) => sameId(c.id, id))
  if (change && at < 0) list.push(change)
  else if (change) list[at] = change
  else if (at >= 0) list.splice(at, 1)
  else return
  if (list.length) storage.setItem(changesKey(userId), JSON.stringify(list))
  else storage.removeItem(changesKey(userId))
}

const withKnown = (known, version) =>
  known.some((v) => sameVersion(v, version)) ? known : [...known, version].slice(-MAX_KNOWN)

// Nothing to send: the account can only have the version the change ends with.
const isNothing = (change) => !change.conflict && !change.known.length && sameVersion(change.base, change.next)

// A new workout still in its own queue, seen as a change from nothing.
function fromNewWorkout(storage, userId, id) {
  const item = loadPending(storage, userId).find((w) => sameId(w.id, id))
  if (!item) return null
  const version = versionOf(item)
  return { id: item.id, base: null, known: item.unsent || item.refusal ? [] : [version], next: version, queuedAt: item.queuedAt ?? "" }
}

export const isQueued = (storage, userId, id) =>
  Boolean(findChange(storage, userId, id) ?? fromNewWorkout(storage, userId, id))

// Queues an edit (`next`) or a deletion (next: null) made on the version `from`. tried: it was
// already sent once, without an answer. known: other versions of this device that may be in the
// account. conflict: the account's version found by that attempt. Merges with what is queued for
// the workout. Returns "" or why it can't be queued: "conflict" (the lifter has to settle the
// last one first), "full" (too many changes) or "storage" (the browser can't keep it).
export function queueChange(storage, userId, { id, from, next: rawNext, tried = false, known = [], conflict }, { at = new Date().toISOString() } = {}) {
  const next = versionOf(rawNext)
  const seen = versionOf(from)
  const change = findChange(storage, userId, id)
  const queued = change ?? fromNewWorkout(storage, userId, id)
  if (queued?.conflict) return "conflict"
  if (!change && loadChanges(storage, userId).length >= MAX_CHANGES) return "full"

  const result = queued
    ? { id: queued.id, base: queued.base, known: queued.known, next, queuedAt: queued.queuedAt }
    : { id, base: seen, known: [], next, queuedAt: at }
  if (!next && seen) result.before = seen
  for (const version of tried ? [...known, next] : known) result.known = withKnown(result.known, version)
  if (conflict) result.conflict = { theirs: conflict.theirs, ...(conflict.returned && { returned: true }) }
  // Another tab queued something this one hadn't shown when the form was opened.
  else if (queued && !sameVersion(queued.next, seen) && !sameVersion(queued.next, next)) {
    result.conflict = { theirs: queued.next, local: true }
  }
  return save(storage, userId, result) ? "" : "storage"
}

// Stores a change where it belongs; false when the storage can't keep it.
function save(storage, userId, change) {
  try {
    // Nothing of it has been sent: it simply stays a new workout.
    if (change.base === null && change.known.every((v) => v === null) && !change.conflict) {
      if (change.next && !hasWarmups(change.next)) {
        if (!replacePending(storage, userId, change.id, change.next, { at: change.queuedAt || undefined })) return false
        store(storage, userId, change.id, null)
        return true
      }
      // Known to be missing says nothing new, but keeps an earlier release from moving it to the
      // other queue when it is edited there.
      change = { ...change, known: change.next ? [null] : [] }
    }
    store(storage, userId, change.id, isNothing(change) ? null : change)
    removePending(storage, userId, change.id)
    return true
  } catch {
    return false
  }
}

// Takes back a queued deletion, or throws away an edit the server refused. If it may have
// reached the account after all, the earlier version is queued to be put back.
export function undoChange(storage, userId, id) {
  const change = findChange(storage, userId, id)
  if (!change || change.conflict) return
  const { base, known } = change
  const back = (change.next === null && change.before) || base || known.findLast(Boolean) || null
  if (!known.length && sameVersion(base, back)) store(storage, userId, id, null)
  else save(storage, userId, { id: change.id, base, known, next: back, queuedAt: change.queuedAt })
}

// The lifter picked a version: "mine" is sent over theirs, "theirs" stays.
export function resolveConflict(storage, userId, id, keep) {
  const change = findChange(storage, userId, id)
  if (!change?.conflict) return
  const { conflict, ...rest } = change
  if (keep === "mine") store(storage, userId, id, { ...rest, known: withKnown(rest.known, conflict.theirs) })
  else if (conflict.local) save(storage, userId, { ...rest, next: conflict.theirs })
  else store(storage, userId, id, null)
}

// --- What sending does with a change (workoutSync.js). `sent` is the version that was sent;
// the lifter may have changed the workout again in the meantime.

export function markSending(storage, userId, id, sent) {
  const change = findChange(storage, userId, id)
  const next = { ...change, known: withKnown(change.known, sent) }
  delete next.refusal
  store(storage, userId, id, next)
}

// The account now has `row`, the version that was sent (null: the workout isn't there).
export function settleChange(storage, userId, id, row) {
  const change = findChange(storage, userId, id)
  if (!change) return
  const next = { ...change, base: versionOf(row), known: [] }
  store(storage, userId, id, isNothing(next) ? null : next)
}

export function markConflict(storage, userId, id, theirs) {
  const change = findChange(storage, userId, id)
  if (change && !change.conflict) store(storage, userId, id, { ...change, conflict: { theirs } })
}

export function markChangeRefused(storage, userId, id, sent, message) {
  const change = findChange(storage, userId, id)
  if (!change || !sameVersion(change.next, sent)) return
  const known = change.known.filter((v) => !sameVersion(v, sent))
  store(storage, userId, id, { ...change, known, refusal: String(message).slice(0, MAX_REFUSAL) })
}

// Drops the changes of workouts deleted another way (an import taken back).
export function forgetChanges(storage, userId, ids) {
  try {
    for (const id of ids) store(storage, userId, id, null)
  } catch {
    // Sending them finds the workouts gone.
  }
}

// --- Showing the queue

export const readQueue = (storage, userId) => ({
  userId,
  added: userId ? loadPending(storage, userId) : [],
  changes: userId ? loadChanges(storage, userId) : [],
})

function withChange(row, change, userId) {
  const { base, next, before, refusal, conflict } = change
  const shown = { ...row, id: row?.id ?? change.id, user_id: userId, ...(next ?? before ?? base ?? {}), refusal, conflict }
  // Not in the account as far as anyone knows: still a new workout to the lifter.
  if (next && base === null && !row) return { ...shown, pending: true }
  return { ...shown, change: next ? "edit" : "delete" }
}

// A new workout that waits as a change.
export const isNewWorkout = (change) => change.base === null && change.next !== null && !change.conflict

const newestFirst = (a, b) => (b.queuedAt || "").localeCompare(a.queuedAt || "")

// The account's workouts with the queue laid over them. New workouts come first, then changes of
// workouts that aren't loaded. One waiting to be deleted is there too, with change: "delete".
export function withQueue(rows, queue, userId) {
  const own = rows.filter((w) => w.user_id === userId)
  if (queue.userId !== userId) return own
  const ids = new Set(own.map((w) => String(w.id)))
  const changes = new Map(queue.changes.map((c) => [String(c.id), c]))
  const added = queue.added
    .filter((w) => !ids.has(w.id) && !changes.has(w.id))
    .map((w) => ({ queuedAt: w.queuedAt, row: { ...pendingRow(w), user_id: userId, pending: true, refusal: w.refusal } }))
  const elsewhere = queue.changes
    .filter((c) => !ids.has(String(c.id)))
    .map((c) => ({ queuedAt: c.queuedAt, isNew: isNewWorkout(c), row: withChange(null, c, userId) }))
  const fresh = [...added, ...elsewhere.filter((c) => c.isNew)].sort(newestFirst)
  return [...[...fresh, ...elsewhere.filter((c) => !c.isNew)].map(({ row }) => row), ...own.map((w) => (changes.has(String(w.id)) ? withChange(w, changes.get(String(w.id)), userId) : w))]
}

// What the card of a queued workout says, "" for one that is just saved.
export function queueMark(workout) {
  if (workout.conflict) return t("Čeká na rozhodnutí")
  if (workout.refusal) return workout.pending ? t("Server ho odmítl") : t("Server změnu odmítl")
  if (workout.change) return workout.change === "delete" ? t("Smaže se po připojení") : t("Úprava čeká na připojení")
  return workout.pending ? t("Čeká na připojení") : ""
}

// "1 změna čeká na připojení." / "3 změny čekají …" / "5 změn čeká …"
export const changesText = (n) => plural(n, "{n} změna čeká na připojení.", "{n} změny čekají na připojení.", "{n} změn čeká na připojení.")
export const refusedChangesText = (n) => plural(n, "{n} změnu server odmítl.", "{n} změny server odmítl.", "{n} změn server odmítl.")
export const conflictsText = (n) =>
  plural(n, "{n} změna čeká na tvoje rozhodnutí.", "{n} změny čekají na tvoje rozhodnutí.", "{n} změn čeká na tvoje rozhodnutí.")
