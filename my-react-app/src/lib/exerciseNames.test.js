import { test, describe } from "vitest"
import assert from "node:assert/strict"
import {
  nameKey,
  matchExercise,
  knownExerciseNames,
  namesToReview,
  renameExercises,
  BUILT_IN_EXERCISES,
} from "./exerciseNames.js"

const known = BUILT_IN_EXERCISES

describe("nameKey", () => {
  test("ignores order, brackets, hyphens, case and plurals; keeps equipment apart", () => {
    assert.deepEqual(nameKey("Bench Press (Barbell)"), { core: "bench press", equipment: "barbell" })
    assert.deepEqual(nameKey("barbell bench-press"), { core: "bench press", equipment: "barbell" })
    assert.deepEqual(nameKey("Shrugs (DB)"), { core: "shrug", equipment: "dumbbell" })
    assert.deepEqual(nameKey("Pullup"), { core: "pull up", equipment: "" })
    assert.deepEqual(nameKey("OHP"), { core: "overhead press", equipment: "" })
    assert.deepEqual(nameKey("Deadlift (Conventional)"), { core: "deadlift", equipment: "" })
  })
})

describe("matchExercise with the built-in list", () => {
  const cases = [
    // Strong and Hevy names
    ["Bench Press (Barbell)", "Bench Press (Barbell)"],
    ["Barbell Bench Press", "Bench Press (Barbell)"],
    ["Squat (Barbell)", "Squat (Barbell Back)"],
    ["Deadlift (Barbell)", "Deadlift (Conventional)"],
    ["Pull Up", "Pull-up"],
    ["Lat Pulldown (Cable)", "Lat Pulldown"],
    ["Seated Row (Cable)", "Seated Cable Row"],
    ["Bicep Curl (Barbell)", "Barbell Curl"],
    ["Shrug (Dumbbell)", "Shrugs (Dumbbell)"],
    ["Lying Leg Curl (Machine)", "Leg Curl (Lying)"],
    ["Leg Extension (Machine)", "Leg Extension"],
    ["Shoulder Press (Dumbbell)", "Dumbbell Shoulder Press"],
    ["Chest Dip", "Dips (Chest)"],
    ["Romanian Deadlift (Barbell)", "Romanian Deadlift"],
    ["Face Pull (Cable)", "Face Pull"],
    ["Push Up", "Push-up"],
    ["plank", "Plank"],
  ]
  for (const [imported, expected] of cases) {
    test(`${imported} → ${expected}`, () => assert.equal(matchExercise(imported, known), expected))
  }

  test("different equipment, different words or grips don't match", () => {
    assert.equal(matchExercise("Bench Press (Dumbbell)", known), null)
    assert.equal(matchExercise("Bicep Curl (Dumbbell)", known), null)
    assert.equal(matchExercise("Triceps Pushdown (Cable - Straight Bar)", known), null)
    assert.equal(matchExercise("Hip Thrust (Barbell)", known), null)
    assert.equal(matchExercise("", known), null)
  })

  test("a bodyweight squat stays a bodyweight squat", () => {
    assert.equal(matchExercise("Squat (Bodyweight)", known), "Bodyweight Squat")
  })
})

describe("matchExercise with the owner's history", () => {
  test("prefers the owner's own spelling and refuses when two names fit equally", () => {
    const own = knownExerciseNames([{ exercises: [{ name: "Incline Press (Dumbbell)" }, { name: "Bench Press" }] }])
    assert.equal(own[0], "Incline Press (Dumbbell)")
    assert.equal(matchExercise("Dumbbell Incline Press", own), "Incline Press (Dumbbell)")
    // "Bench Press" (own) and "Bench Press (Barbell)" (built in) both fit "Bench Press (Barbell)", but the
    // built-in one has the same equipment, so it wins.
    assert.equal(matchExercise("Barbell Bench Press", own), "Bench Press (Barbell)")
    // A name that is known as it is stays itself, even when another spelling has the same words.
    assert.equal(matchExercise("barbell bench press", ["Bench Press (Barbell)", "Barbell Bench Press"]), "Barbell Bench Press")
    // With no equipment, both fit: no guess.
    assert.equal(matchExercise("bench press", ["Bench Press (Barbell)", "Bench Press (Dumbbell)"]), null)
  })

  test("known names keep their exact spelling and list each name once", () => {
    assert.deepEqual(knownExerciseNames([{ exercises: [{ name: " Plank " }, { name: "Custom Row" }] }]).slice(0, 2), [
      "Plank",
      "Custom Row",
    ])
    assert.equal(knownExerciseNames([]).length, new Set(BUILT_IN_EXERCISES).size)
  })
})

describe("namesToReview", () => {
  test("lists each unknown name once, with a suggestion when there is one", () => {
    const imported = [
      { exercises: [{ name: "Barbell Bench Press" }, { name: "Plank" }, { name: "Hip Thrust (Barbell)" }] },
      { exercises: [{ name: "Barbell Bench Press" }, { name: "plank" }] },
    ]
    assert.deepEqual(namesToReview(imported, known), [
      { name: "Barbell Bench Press", suggestion: "Bench Press (Barbell)" },
      { name: "Hip Thrust (Barbell)", suggestion: null },
    ])
  })
})

describe("renameExercises", () => {
  test("renames by the map and joins neighbours that became the same", () => {
    const imported = [
      {
        date: "2025-11-24",
        type: "push",
        note: "",
        exercises: [
          { name: "Barbell Bench Press", sets: 2, reps: 6, weight: 80 },
          { name: "Bench Press (Barbell)", sets: 1, reps: 6, weight: 80 },
          { name: "Dips", sets: 3, reps: 10, weight: 0 },
        ],
      },
    ]
    const renamed = renameExercises(imported, { "Barbell Bench Press": "Bench Press (Barbell)" })
    assert.deepEqual(renamed[0].exercises, [
      { name: "Bench Press (Barbell)", sets: 3, reps: 6, weight: 80 },
      { name: "Dips", sets: 3, reps: 10, weight: 0 },
    ])
    // The input is left as it was.
    assert.equal(imported[0].exercises[0].name, "Barbell Bench Press")
    assert.equal(imported[0].exercises[1].sets, 1)
  })
})
