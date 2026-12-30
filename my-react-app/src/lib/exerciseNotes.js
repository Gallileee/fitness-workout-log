// src/lib/exerciseNotes.js
// What the lifter wants to remember about an exercise: a note ("seat on 4") and its own rest. Pure functions.
import { perExercise } from "./perExercise.js"

export const MAX_NOTE = 300
export const RESTS = [60, 90, 120, 180, 240, 300] // seconds

// { note, rest }: rest is null for the general one. Null when there is nothing in it.
export function sanitizeExerciseNote(value) {
  const note = typeof value?.note === "string" ? value.note.trim().slice(0, MAX_NOTE) : ""
  const rest = RESTS.includes(value?.rest) ? value.rest : null
  return note || rest ? { note, rest } : null
}

export const exerciseNotes = perExercise("exerciseNotes", sanitizeExerciseNote)
