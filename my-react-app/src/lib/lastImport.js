// src/lib/lastImport.js
// The last CSV import, so it can be undone: which workouts it saved (their ids),
// from which file and when. Kept in the browser (localStorage) under the user's
// id, like the settings: an import made in another browser can't be undone here.
// Pure functions plus the delete, which takes the client so it can be tested.
import { t } from "./i18n.js"

export const MAX_IMPORT_IDS = 2000
// PostgREST puts the ids of an `in` filter into the URL; batches keep it short.
export const DELETE_BATCH = 100

export const lastImportKey = (userId) => `fitness.lastImport.${userId}`

const validId = (id) => (typeof id === "string" && id.length > 0 && id.length <= 64) || Number.isSafeInteger(id)

// { fileName, at, ids } or null when the value isn't a usable record.
export function sanitizeLastImport(value) {
  if (!value || typeof value !== "object") return null
  const ids = Array.isArray(value.ids) ? [...new Set(value.ids.filter(validId))].slice(0, MAX_IMPORT_IDS) : []
  const at = typeof value.at === "string" && !Number.isNaN(Date.parse(value.at)) ? value.at : null
  if (!ids.length || !at) return null
  const fileName = typeof value.fileName === "string" ? value.fileName.slice(0, 200) : ""
  return { fileName, at, ids }
}

export function loadLastImport(storage, userId) {
  try {
    const raw = storage?.getItem(lastImportKey(userId))
    return sanitizeLastImport(raw ? JSON.parse(raw) : null)
  } catch {
    return null
  }
}

// Returns the stored record, or null when there was nothing to store or storage failed.
export function saveLastImport(storage, userId, { fileName, ids, at = new Date().toISOString() }) {
  const record = sanitizeLastImport({ fileName, ids, at })
  try {
    if (record) storage?.setItem(lastImportKey(userId), JSON.stringify(record))
    else storage?.removeItem(lastImportKey(userId))
    return record
  } catch {
    return null
  }
}

export function clearLastImport(storage, userId) {
  try {
    storage?.removeItem(lastImportKey(userId))
  } catch {
    // Nothing to do: the record just stays until the next import replaces it.
  }
}

// The ids of the import's workouts that are still in the list (some may have been
// deleted one by one since).
export function presentImportIds(record, workouts) {
  if (!record) return []
  const present = new Set((workouts || []).map((w) => String(w.id)))
  return record.ids.filter((id) => present.has(String(id)))
}

// Deletes the workouts with these ids, in batches. Returns the ids that were deleted;
// on a failed batch it throws an error whose `deleted` holds the ids deleted before it.
export async function deleteWorkoutsByIds(client, userId, ids) {
  const deleted = []
  for (let i = 0; i < ids.length; i += DELETE_BATCH) {
    const batch = ids.slice(i, i + DELETE_BATCH)
    const { error } = await client.from("workouts").delete().in("id", batch).eq("user_id", userId)
    if (error) {
      const err = new Error(error.message || t("neznámá chyba"))
      err.deleted = deleted
      throw err
    }
    deleted.push(...batch)
  }
  return deleted
}
