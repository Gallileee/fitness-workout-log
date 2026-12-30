import { beforeEach, expect, test } from "vitest"
import { exerciseNotes, sanitizeExerciseNote } from "./exerciseNotes"

beforeEach(() => localStorage.clear())
const save = (name, value) => exerciseNotes.save(localStorage, "me", name, sanitizeExerciseNote(value))
const load = () => exerciseNotes.load(localStorage, "me")

test("a note, a rest or both; nothing is nothing", () => {
  expect(sanitizeExerciseNote({ note: " seat on 4 ", rest: 180 })).toEqual({ note: "seat on 4", rest: 180 })
  expect(sanitizeExerciseNote({ note: "x".repeat(400) }).note).toHaveLength(300)
  expect(sanitizeExerciseNote({ note: "", rest: 60 })).toEqual({ note: "", rest: 60 })
  for (const value of [null, {}, { note: "  " }, { note: 5, rest: "60" }, { rest: 61 }]) expect(sanitizeExerciseNote(value)).toBeNull()
})

test("is kept for the exercise in any letters, and removed again", () => {
  save(" Leg Press ", { note: "seat on 4" })
  expect(exerciseNotes.find(load(), "LEG PRESS")).toEqual({ note: "seat on 4", rest: null })
  expect(exerciseNotes.load(localStorage, "someone else")).toEqual({})
  save("leg press", { note: "" })
  expect(load()).toEqual({})
})

test("goes with another name, unless that one has its own", () => {
  save("Bench", { note: "narrow" })
  expect(exerciseNotes.rename(localStorage, "me", "bench", "Press")).toEqual({ press: { note: "narrow", rest: null } })
  save("Bench", { note: "wide" })
  expect(exerciseNotes.rename(localStorage, "me", "Bench", "Press")).toEqual({ press: { note: "narrow", rest: null } })
  expect(exerciseNotes.rename(localStorage, "me", "Press", "PRESS")).toEqual({ press: { note: "narrow", rest: null } })
  expect(exerciseNotes.rename(localStorage, "me", "Squat", "Press")).toEqual({ press: { note: "narrow", rest: null } })
  expect(load()).toEqual({ press: { note: "narrow", rest: null } })
})
