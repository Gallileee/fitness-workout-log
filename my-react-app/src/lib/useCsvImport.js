// src/lib/useCsvImport.js
// Saving the workouts of a CSV file, and taking the last import back.
import { useState } from "react"
import { supabase } from "../supabaseClient"
import { browserStorage } from "./preferences.js"
import { forgetChanges } from "./pendingChanges.js"
import { loadLastImport, saveLastImport, clearLastImport, presentImportIds, deleteWorkoutsByIds, sanitizeLastImport } from "./lastImport.js"

// user: who is signed in, or null. log: useWorkoutLog().
// Returns { lastImport, lastImportIds, importWorkouts, undoImport }; lastImportIds: its workouts that still exist.
export function useCsvImport(user, log) {
  const { workouts, setRows, refreshQueue } = log
  const userId = user?.userId ?? null
  // The last CSV import (lib/lastImport.js) of the signed-in user, kept in the browser:
  // { userId, record }, read again whenever the user changes.
  const [lastImportState, setLastImportState] = useState({ userId: null, record: null })

  // Another user (or sign-out): read that user's record while rendering, React's pattern
  // for state that follows a prop, so there's no frame with the previous user's import.
  if (lastImportState.userId !== userId) {
    setLastImportState({ userId, record: userId ? loadLastImport(browserStorage(), userId) : null })
  }
  const lastImport = lastImportState.userId === userId ? lastImportState.record : null
  const lastImportIds = presentImportIds(lastImport, workouts)

  // Deletes the last import's workouts that still exist. Returns how many were deleted;
  // throws on failure, after removing those that were deleted before it.
  const undoImport = async () => {
    const storage = browserStorage()
    let deleted = []
    try {
      deleted = await deleteWorkoutsByIds(supabase, user.userId, lastImportIds)
      clearLastImport(storage, user.userId)
      setLastImportState({ userId: user.userId, record: null })
      return deleted.length
    } catch (err) {
      deleted = err.deleted ?? []
      const rest = lastImportIds.filter((id) => !deleted.includes(id))
      setLastImportState({ userId: user.userId, record: saveLastImport(storage, user.userId, { ...lastImport, ids: rest }) })
      throw err
    } finally {
      const gone = new Set(deleted.map(String))
      forgetChanges(storage, user.userId, deleted)
      refreshQueue()
      log.touch()
      setRows((prev) => prev.filter((w) => !gone.has(String(w.id))))
    }
  }

  // Saves the workouts from a CSV import in one request, so either all of them
  // are saved or none. Returns how many were saved; throws on failure, and
  // Settings shows the error.
  const importWorkouts = async (imported, { fileName = "" } = {}) => {
    const payload = imported.map((w, i) => ({
      user_id: user.userId,
      date: w.date,
      type: w.type,
      note: w.note,
      exercises: w.exercises.map((ex, j) => ({ ...ex, id: Date.now() + i * 1000 + j + Math.random() })),
    }))
    const { data, error } = await supabase.from("workouts").insert(payload).select()
    if (error) throw new Error(error.message)
    const saved = data || []
    log.touch()
    setRows((prev) => [...saved, ...prev].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)))
    const record = saveLastImport(browserStorage(), user.userId, { fileName, ids: saved.map((w) => w.id) })
    // Even if the browser couldn't store it, this session can still undo the import.
    setLastImportState({ userId: user.userId, record: record ?? sanitizeLastImport({ fileName, ids: saved.map((w) => w.id), at: new Date().toISOString() }) })
    return saved.length
  }

  return { lastImport, lastImportIds, importWorkouts, undoImport }
}
