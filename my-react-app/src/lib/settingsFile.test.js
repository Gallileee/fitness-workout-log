import { describe, expect, test } from "vitest"
import { mergeSettings, settingsToText, textToSettings } from "./settingsFile"
import { DEFAULT_PREFERENCES } from "./preferences"

const mine = {
  preferences: { ...DEFAULT_PREFERENCES, accent: "rose", units: "imperial", exerciseRepRanges: { squat: "4-6" }, exerciseMuscles: { sled: "quads" } },
  goals: { squat: { weight: 150, reps: 3 } },
  notes: { squat: { note: "nízko", rest: 180 } },
}

describe("the file", () => {
  test("goes out and comes back the same", () => {
    expect(textToSettings(`\uFEFF${settingsToText(mine)}`)).toEqual(mine)
  })

  test("another file says so, and one from a newer app isn't guessed", () => {
    for (const text of ["", "{", "[]", "null", "5", '{"app":"x"}', "date,workout_type"]) expect(() => textToSettings(text)).toThrow("není soubor s nastavením")
    expect(() => textToSettings('{"app":"fitness-workout-log","version":2}')).toThrow("novější verze")
    expect(() => textToSettings('{"app":"fitness-workout-log"}')).toThrow("novější verze")
  })

  test("what it can't be is left out", () => {
    const bad = { app: "fitness-workout-log", version: 1, preferences: { accent: "plaid", units: "imperial", hack: 1 }, goals: { a: { weight: -1, reps: 5 }, " B ": { weight: 50, reps: 5 } }, notes: "x" }
    const { preferences, goals, notes } = textToSettings(JSON.stringify(bad))
    expect(preferences).toEqual({ ...DEFAULT_PREFERENCES, units: "imperial" })
    expect([goals, notes]).toEqual([{ b: { weight: 50, reps: 5 } }, {}])
    expect(textToSettings('{"app":"fitness-workout-log","version":1}')).toEqual({ preferences: DEFAULT_PREFERENCES, goals: {}, notes: {} })
  })
})

test("the file wins for the same thing, what is only here stays, and so do the account's muscles", () => {
  const here = {
    preferences: { ...DEFAULT_PREFERENCES, accent: "blue", exerciseRepRanges: { squat: "8-12", curl: "12-15" }, exerciseMuscles: { sled: "calves" } },
    goals: { squat: { weight: 100, reps: 1 }, bench: { weight: 90, reps: 5 } },
    notes: { bench: { note: "úzko", rest: null } },
  }
  const merged = mergeSettings(here, mine)
  expect(merged.preferences).toMatchObject({ accent: "rose", units: "imperial", exerciseRepRanges: { squat: "4-6", curl: "12-15" }, exerciseMuscles: { sled: "calves" } })
  expect(merged.goals).toEqual({ squat: { weight: 150, reps: 3 }, bench: { weight: 90, reps: 5 } })
  expect(merged.notes).toEqual({ ...here.notes, ...mine.notes })
})
