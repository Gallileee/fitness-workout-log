// src/lib/exerciseMusclesStore.js
// Muscles assigned by hand to exercise names (preferences.exerciseMuscles,
// { "sled push": "quads" }), kept in the Supabase table `exercise_muscles`
// (see supabase/migrations) so they follow the user to another device. The
// browser's copy in the preferences stays: the card reads it, and it is the
// fallback when the table is missing. The client is passed in, so the
// functions can be tested with a fake instead of a real Supabase project.
import { exerciseKey } from "./plates.js"
import { sanitizeExerciseMuscles, withExerciseMuscle } from "./preferences.js"
import { MUSCLE_CHOICES } from "./muscles.js"

export const EXERCISE_MUSCLES_TABLE = "exercise_muscles"
// Set (to the user id) after the first load from an account on this device. Until then,
// the browser's choices predate the account storage and are uploaded once.
export const SYNCED_KEY = "fitness.exerciseMusclesInAccount"

// Rows ({ exercise_name, muscle }) to the preferences' map, sanitised like it.
export function musclesFromRows(rows) {
  const map = {}
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row && typeof row.exercise_name === "string") map[row.exercise_name] = row.muscle
  }
  return sanitizeExerciseMuscles(map)
}

// The user's choices. Throws on database errors (e.g. the migration was not
// run), so the caller can keep using the browser's copy.
export async function loadExerciseMuscles(client, userId) {
  const { data, error } = await client.from(EXERCISE_MUSCLES_TABLE).select("exercise_name, muscle").eq("user_id", userId)
  if (error) throw error
  return musclesFromRows(data)
}

// Saves the choice for one name; "" (or anything that isn't a muscle or "none") deletes it.
export async function saveExerciseMuscle(client, userId, name, muscle) {
  const key = exerciseKey(name)
  if (!key) return
  if (!MUSCLE_CHOICES.includes(muscle)) {
    const { error } = await client.from(EXERCISE_MUSCLES_TABLE).delete().eq("user_id", userId).eq("exercise_name", key)
    if (error) throw error
    return
  }
  const { error } = await client
    .from(EXERCISE_MUSCLES_TABLE)
    .upsert({ user_id: userId, exercise_name: key, muscle, updated_at: new Date().toISOString() }, { onConflict: "user_id,exercise_name" })
  if (error) throw error
}

// The browser's choices for names the account doesn't have.
export function missingFromAccount(account, local) {
  return Object.fromEntries(Object.entries(sanitizeExerciseMuscles(local)).filter(([key]) => !(key in account)))
}

function wasSynced(storage) {
  try {
    return Boolean(storage?.getItem(SYNCED_KEY))
  } catch {
    return false
  }
}

function markSynced(storage, userId) {
  try {
    storage?.setItem(SYNCED_KEY, String(userId))
  } catch {
    // Storage is unavailable, so the preferences aren't kept either: nothing to upload next time.
  }
}

// Whether the browser's copy mirrors an account (so it is cleared on sign-out).
export function browserCopyIsFromAccount(storage) {
  return wasSynced(storage)
}

// Loads the account's choices and returns the map to use. On the first load on this
// device, the browser's earlier choices (`local`) are uploaded first; a name the
// account already has keeps the account's muscle. Throws when the table can't be
// read or the upload fails; the device is then not marked, so it is tried again.
// The mark is read before the load: a sync that started earlier (the app starts one per
// user change) may mark the device meanwhile, and this load may not have its upload yet.
export async function syncExerciseMuscles(client, userId, local, storage) {
  const synced = wasSynced(storage)
  const account = await loadExerciseMuscles(client, userId)
  if (synced) return account
  const missing = missingFromAccount(account, local)
  const rows = Object.entries(missing).map(([exercise_name, muscle]) => ({ user_id: userId, exercise_name, muscle }))
  if (rows.length) {
    const { error } = await client
      .from(EXERCISE_MUSCLES_TABLE)
      .upsert(rows, { onConflict: "user_id,exercise_name", ignoreDuplicates: true })
    if (error) throw error
  }
  markSynced(storage, userId)
  return sanitizeExerciseMuscles({ ...missing, ...account })
}

// The map with choices made meanwhile ({ key: muscle or "" }) applied on top.
export function withEdits(map, edits) {
  return Object.entries(edits || {}).reduce((result, [name, muscle]) => withExerciseMuscle(result, name, muscle), map)
}

// Runs tasks one after another in the order they were added, so a later save can't
// overtake an earlier one. A failed task doesn't stop the ones after it.
export function createSerialQueue() {
  let last = Promise.resolve()
  return function enqueue(task) {
    const result = last.then(task)
    last = result.catch(() => {})
    return result
  }
}
