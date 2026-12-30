import { describe, expect, test } from "vitest"
import { planRename, renameInPreferences, renameInTemplates } from "./renameExercise"
import { DEFAULT_PREFERENCES } from "./preferences"

const ex = (name, extra) => ({ id: 1, name, sets: 3, reps: 5, weight: 100, ...extra })
const workout = (id, ...exercises) => ({ id, date: "2026-12-01", type: "push", note: "", exercises })

describe("planRename", () => {
  test("only the workouts with the exercise, in any letters, and nothing else of them", () => {
    const log = [workout(1, ex("bench "), ex("Squat")), workout(2, ex("Squat")), workout(3, ex("BENCH", { rpe: 8 }), { ...ex("Bench"), sets: 0, warmupSets: 2 })]
    const plan = planRename(log, "Bench", " Bench Press ")
    expect(plan).toMatchObject({ to: "Bench Press", joins: 0 })
    expect(plan.workouts.map(({ workout: w, exercises }) => [w.id, exercises])).toEqual([
      [1, [ex("Bench Press"), ex("Squat")]],
      [3, [ex("Bench Press", { rpe: 8 }), { ...ex("Bench Press"), sets: 0, warmupSets: 2 }]],
    ])
    expect(log[0].exercises[0].name).toBe("bench ")
  })

  test("says how many workouts it would join", () => {
    const log = [workout(1, ex("Bench")), workout(2, ex("bench press")), workout(3, ex("Bench"), ex("Bench Press"))]
    expect(planRename(log, "Bench", "Bench Press").joins).toBe(2)
  })

  test("only the letters: the same exercise, joined with nothing", () => {
    const plan = planRename([workout(1, ex("bench")), workout(2, ex("Bench"))], "bench", "Bench")
    expect([plan.workouts.map((c) => c.workout.id), plan.joins]).toEqual([[1], 0])
  })

  test("nothing to do, or not a name", () => {
    const log = [workout(1, ex("Bench")), { ...workout(2), exercises: null }]
    for (const [from, to] of [["Bench", "Bench"], ["Bench", " "], ["Bench", "x".repeat(101)], ["Squat", "Front Squat"], ["", "x"]]) expect(planRename(log, from, to)).toBeNull()
    expect(planRename(null, "Bench", "x")).toBeNull()
  })
})

describe("what is set for the exercise", () => {
  const set = { ...DEFAULT_PREFERENCES, exerciseRepRanges: { bench: "4-6" }, plateLoading: { bench: "barbell" }, exerciseMuscles: { bench: "chest" }, importNames: { "bp (strong)": "Bench", other: "Squat", kept: "" } }

  test("goes with it, also what an import should call it", () => {
    const { preferences, muscle } = renameInPreferences(set, "Bench", "Flat Press")
    expect(preferences).toMatchObject({ exerciseRepRanges: { "flat press": "4-6" }, plateLoading: { "flat press": "barbell" }, exerciseMuscles: { "flat press": "chest" } })
    expect(preferences.importNames).toEqual({ "bp (strong)": "Flat Press", other: "Squat", kept: "" })
    expect(muscle).toBe("chest")
  })

  test("what the other exercise has stays", () => {
    const both = { ...set, exerciseRepRanges: { bench: "4-6", press: "8-12" }, exerciseMuscles: { bench: "chest", press: "shoulders" } }
    const { preferences, muscle } = renameInPreferences(both, "Bench", "Press")
    expect([preferences.exerciseRepRanges, preferences.exerciseMuscles, muscle]).toEqual([{ press: "8-12" }, { press: "shoulders" }, undefined])
  })

  test("only other letters change nothing", () => {
    expect(renameInPreferences(set, "bench", "BENCH")).toEqual({ preferences: set, muscle: undefined })
  })
})

test("only the templates with it", () => {
  const templates = [{ id: 1, name: "A", type: "push", exercises: [ex("Bench"), ex("Dips")] }, { id: 2, name: "B", type: "legs", exercises: [ex("Squat")] }]
  expect(renameInTemplates(templates, "bench", "Press")).toEqual([{ ...templates[0], exercises: [ex("Press"), ex("Dips")] }])
})
