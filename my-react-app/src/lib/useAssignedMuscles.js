// src/lib/useAssignedMuscles.js
// Muscles assigned by hand live in the account (lib/exerciseMusclesStore.js), with preferences.exerciseMuscles as the
// browser's copy. Returns assign(name, muscle).
import { useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "../supabaseClient"
import { createSerialQueue, saveExerciseMuscle, syncExerciseMuscles, withEdits } from "./exerciseMusclesStore"
import { exerciseKey } from "./plates"
import { browserStorage, loadPreferences, withExerciseMuscle } from "./preferences"
import { requireSession } from "./session"

export function useAssignedMuscles(user, setPreferences) {
  const [musclesAttempt, setMusclesAttempt] = useState(0)
  // For the signed-in user: { userId, status: "loading" | "account" | "local", edits made before "account", save queue }.
  const musclesSyncRef = useRef(null)

  // LOAD ASSIGNED MUSCLES from the account. The first load on this device uploads the
  // browser's earlier choices (the account wins on a name it already has). Without the
  // table (migration not run) the browser's copy keeps working and a warning is logged.
  useEffect(() => {
    if (!user) return
    const userId = user.userId
    let cancelled = false
    // Choices made while the account couldn't be reached are saved to it now.
    const previous = musclesSyncRef.current
    const unsaved = previous?.userId === userId && previous.status !== "account" ? previous.edits : {}
    const sync = { userId, status: "loading", edits: unsaved, enqueue: createSerialQueue() }
    musclesSyncRef.current = sync
    const storage = browserStorage()
    requireSession(supabase, userId)
      .then(() => syncExerciseMuscles(supabase, userId, loadPreferences(storage).exerciseMuscles, storage))
      .then((map) => {
        if (cancelled) return
        sync.status = "account"
        for (const [name, muscle] of Object.entries(unsaved)) {
          sync
            .enqueue(() => saveExerciseMuscle(supabase, userId, name, muscle))
            .catch((err) => console.warn("Přiřazení partie se do účtu neuložilo:", err))
        }
        setPreferences((p) => ({ ...p, exerciseMuscles: withEdits(map, sync.edits) }))
      })
      .catch((err) => {
        if (cancelled) return
        sync.status = "local"
        console.warn("Přiřazené partie se nepovedlo načíst z účtu, zůstávají jen v prohlížeči:", err)
      })
    return () => {
      cancelled = true
    }
  }, [user, musclesAttempt, setPreferences])

  // A muscle chosen in the card ("" undoes it): kept in the browser at once and saved to
  // the account in order; if the account couldn't be loaded, once it is.
  const assign = useCallback((name, muscle) => {
    setPreferences((p) => ({ ...p, exerciseMuscles: withExerciseMuscle(p.exerciseMuscles, name, muscle) }))
    const sync = musclesSyncRef.current
    if (!user || !sync) return
    if (sync.status !== "account") sync.edits = { ...sync.edits, [exerciseKey(name)]: muscle }
    if (sync.status === "local") return
    const userId = user.userId
    sync
      .enqueue(() => saveExerciseMuscle(supabase, userId, name, muscle))
      .catch((err) => console.warn("Přiřazení partie se do účtu neuložilo:", err))
  }, [user, setPreferences])

  // The connection is back: load what couldn't be loaded without it.
  useEffect(() => {
    const onOnline = () => {
      if (musclesSyncRef.current?.status === "local") setMusclesAttempt((n) => n + 1)
    }
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [])

  return assign
}
