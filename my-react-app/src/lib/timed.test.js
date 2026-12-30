import { describe, expect, test } from "vitest"
import { isHeld, repsText, timeText } from "./timed.js"
import { addSet, changeSet, formatSets, groupExercises, repeatSet, workingSets } from "./setLog.js"
import { estimateOneRepMax, oneRepMaxHistory, personalRecords, workoutVolume } from "./stats.js"
import { beats, bestLifts } from "./records.js"
import { bestSets, exerciseSessions } from "./exerciseHistory.js"
import { suggestProgression } from "./progression.js"
import { liftProgress, lighterWorkout } from "./stall.js"
import { summarizeWorkout } from "./workoutSummary.js"
import { templateFromWorkout } from "./templates.js"
import { sanitizeDraft } from "./workoutDraft.js"
import { lastPerformance } from "./history.js"
import { isReached } from "./goals.js"
import { workoutsToCsv } from "./csvExport.js"
import { csvToWorkouts, planImport } from "./csvImport.js"
import { renameExercises } from "./exerciseNames.js"

const plank = (seconds, more) => ({ id: seconds, name: "Plank", sets: 3, reps: seconds, weight: 0, timed: true, ...more })
const workout = (date, ...exercises) => ({ id: date, date, type: "core", note: "", exercises })

test("times", () => {
  expect([5, 59, 60, 90, 605, "45", null, -3].map(timeText)).toEqual(["5 s", "59 s", "1:00", "1:30", "10:05", "45 s", "0 s", "0 s"])
  expect(repsText({ reps: 8 })).toBe("8")
})

test("names of what is held", () => {
  for (const name of ["Plank", "Side Plank", "Wall Sit", "Dead Hang", "Farmer's Carry", "Hollow Hold", "L-sit", "Výdrž ve visu"]) expect(isHeld(name), name).toBe(true)
  for (const name of ["Hanging Leg Raise", "Bench Press (Barbell)", "Walking Lunge", "Sit-up", "Hang Clean", "Threshold Row", "", null]) expect(isHeld(name), name).toBe(false)
})

describe("written down", () => {
  test("equal, different and with a weight", () => {
    expect(formatSets([plank(45)])).toBe("3×45 s")
    expect(formatSets([plank(60, { sets: 1 }), plank(45, { sets: 1 })])).toBe("1:00, 45 s")
    expect(formatSets([plank(90, { weight: 10 })])).toBe("3×1:30 · 10 kg")
  })
  test("seconds and repetitions of the same number aren't the same sets", () => {
    expect(formatSets([plank(10, { sets: 1 }), plank(10, { sets: 1, timed: undefined })])).toBe("10 s, 10")
  })
})

describe("the mark survives", () => {
  const list = [plank(45)]
  test("in changed, added and repeated sets", () => {
    const changed = changeSet(list, 0, 2, { reps: 30 }, () => "new")
    expect(formatSets(changed)).toBe("45 s, 45 s, 30 s")
    expect(formatSets(addSet(changed, 0, () => "n"))).toBe("45 s, 45 s, 30 s, 30 s")
    expect(formatSets(repeatSet(changed, 0, 0, () => "n"))).toBe("3×45 s")
  })
  test("in a draft, also over the limit of repetitions, but not over an hour", () => {
    expect(sanitizeDraft({ exercises: [plank(300)] }).exercises[0]).toMatchObject({ reps: 300, timed: true })
    expect(sanitizeDraft({ exercises: [plank(3601)] })).toBe(null)
    expect(sanitizeDraft({ exercises: [plank(300, { timed: "yes" })] })).toBe(null)
  })
  test("in a template and in last time's numbers", () => {
    const w = workout("2026-12-01", plank(45), plank(30, { sets: 1 }))
    expect(templateFromWorkout(w, "Core").exercises).toEqual([{ name: "Plank", sets: 4, reps: 30, weight: 0, timed: true }])
    expect(lastPerformance([w], "plank").entries.every((ex) => ex.timed)).toBe(true)
  })
  test.each(["cs", "en"])("in CSV in %s", (language) => {
    const w = workout("2026-12-01", plank(45), { name: "Crunch", sets: 3, reps: 12, weight: 0 })
    const { workouts, errors } = csvToWorkouts(workoutsToCsv([w], { language }))
    expect(errors).toEqual([])
    expect(workouts[0].exercises).toEqual([{ name: "Plank", sets: 3, reps: 45, weight: 0, timed: true }, { name: "Crunch", sets: 3, reps: 12, weight: 0 }])
  })
})

describe("what multiplies repetitions leaves them out", () => {
  const held = workout("2026-12-01", plank(8, { weight: 20 }))
  test("volume and 1RM", () => {
    expect(estimateOneRepMax(20, 8)).toBeGreaterThan(0) // it would have one
    expect(workoutVolume(held)).toBe(0)
    expect(oneRepMaxHistory([held], "Plank")).toEqual([])
    expect(personalRecords([held])[0]).toMatchObject({ bestWeight: 20, bestE1rm: null })
    expect(bestLifts([held], "Plank")).toMatchObject({ weight: 20, e1rm: null })
    expect(beats(plank(10, { weight: 20 }), { weight: 20, e1rm: 21, e1rmWeight: 20 })).toBe(null)
  })
  test("goals", () => {
    expect(isReached(exerciseSessions([workout("2026-12-01", plank(60, { weight: 50 }))], "Plank"), { weight: 40, reps: 5 })).toBe(false)
  })
})

describe("compared with last time", () => {
  test("a longer hold is better", () => {
    const [before, now] = [workout("2026-12-01", plank(45)), workout("2026-12-08", plank(50))]
    expect(summarizeWorkout(now, [before]).lifts[0].change).toBe("up")
    expect(suggestProgression(workingSets(before.exercises))).toEqual({ sets: 3, reps: 50, weight: 0, timed: true, reason: "time" })
    expect(suggestProgression(workingSets([plank(3600)]))).toBe(null)
  })
  test("seconds aren't compared with repetitions, as someone may have written them before", () => {
    const before = workout("2026-12-01", plank(12, { timed: undefined }))
    const now = workout("2026-12-08", plank(50))
    expect(summarizeWorkout(now, [before]).lifts[0].change).toBe(null)
    expect(bestSets(exerciseSessions([now, before], "Plank")).map(repsText)).toEqual(["12", "50 s"])
  })
  test("a hold that doesn't get longer is stuck, and the lighter one is still a hold", () => {
    const log = ["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"].map((date) => workout(date, plank(60))).reverse()
    const sessions = exerciseSessions(log, "Plank")
    expect(liftProgress(sessions, { on: new Date(2026, 11, 1) }).stalled).toBe(true)
    expect(formatSets([lighterWorkout(workingSets(sessions[0].entries), "metric")])).toBe("2×1:00")
  })
})

describe("files of other apps", () => {
  const head = '"Date","Workout Name","Duration","Exercise Name","Set Order","Weight","Reps","Distance","Seconds","Notes","Workout Notes","RPE"\n'
  const row = (name, reps, distance, seconds) => `"2025-11-24 18:02:11","Push","1h","${name}","1","0","${reps}","${distance}","${seconds}","","",""\n`
  const strong = (...rows) => csvToWorkouts(head + rows.join(""))

  test("a hold is kept, cardio isn't", () => {
    const { workouts, skipped } = strong(row("Dips", 8, "", "0"), row("Plank", 0, "", "60"), row("Running", 0, "5000", "300"), row("Treadmill", 0, "", "1800"), row("Nothing", 0, "", ""))
    expect(workouts[0].exercises.map((ex) => ex.name)).toEqual(["Dips", "Plank"])
    expect(skipped.noReps).toBe(3)
  })
  test("a set with repetitions and a time has repetitions", () => {
    expect(strong(row("Dips", 8, "", "40")).workouts[0].exercises[0]).toEqual({ name: "Dips", sets: 1, reps: 8, weight: 0 })
  })
  test("a file imported before there were timed sets isn't added again", () => {
    const { workouts } = strong(row("Dips", 8, "", "0"), row("Plank", 0, "", "60"))
    const imported = workouts.map((w) => ({ ...w, exercises: w.exercises.filter((ex) => !ex.timed) }))
    expect(planImport(workouts, imported)).toEqual({ fresh: [], duplicates: 1 })
  })
  test("a workout with only holds is known by them", () => {
    const { workouts } = strong(row("Plank", 0, "", "60"))
    expect(planImport(workouts, workouts).duplicates).toBe(1)
    expect(planImport(workouts, [{ ...workouts[0], exercises: [{ name: "Plank", sets: 1, reps: 60, weight: 0 }] }]).fresh).toHaveLength(1)
  })
  test("joined names keep seconds and repetitions apart", () => {
    const [w] = renameExercises([workout("2026-12-01", plank(30), { name: "Planks", sets: 1, reps: 30, weight: 0 })], { Planks: "Plank" })
    expect(w.exercises).toHaveLength(2)
  })
})

test("rows of the app's file that can't be", () => {
  const errors = (reps, seconds) => csvToWorkouts(`date,workout_type,exercise,sets,reps,weight_kg,note,seconds\n2026-12-01,core,Plank,3,${reps},0,,${seconds}\n`).errors.map((e) => e.message)
  expect(errors("", 45)).toEqual([])
  expect(errors(0, 45)).toEqual([])
  expect(errors(10, 45)[0]).toContain("nech jen jedno")
  expect(errors("", "1:30")[0]).toContain("sekundy musí být")
  expect(errors("", 3601)[0]).toContain("sekundy musí být")
  expect(errors("", "")[0]).toContain("opakování musí být")
})

test("one exercise with both kinds stays one", () => {
  expect(groupExercises([plank(30), plank(12, { timed: undefined })])).toHaveLength(1)
  expect(workingSets([plank(30), plank(12, { sets: 1, timed: undefined })])).toMatchObject({ sets: 3, reps: 30, timed: true })
})
