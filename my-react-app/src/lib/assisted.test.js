import { describe, expect, test } from "vitest"
import { canBeHelped, isHelped, signed } from "./assisted.js"
import { formatSets, workingSets } from "./setLog.js"
import { workoutVolume, oneRepMaxHistory, personalRecords } from "./stats.js"
import { standingRecords } from "./records.js"
import { bestSets, exerciseSessions } from "./exerciseHistory.js"
import { suggestProgression } from "./progression.js"
import { liftProgress, lighterWorkout } from "./stall.js"
import { summarizeWorkout } from "./workoutSummary.js"
import { csvToWorkouts, planImport } from "./csvImport.js"
import { versionOf } from "./pendingChanges.js"
import { readableWorkout } from "./readable.js"
import { normalizeTemplate } from "./templates.js"
import { workoutsToCsv } from "./csvExport.js"

const NAME = "Pull-up (Assisted)"
const helped = (help, reps = 8) => ({ id: 1, name: NAME, sets: 3, reps, weight: signed(help, true) })
const on = (date, ...exercises) => ({ id: date, date, type: "pull", note: "", exercises })

test("no help is no weight, not minus nothing", () => {
  expect(Object.is(signed(0, true), 0)).toBe(true)
  expect(signed(20, true)).toBe(-20)
  expect(signed(20, false)).toBe(20)
})

test("names", () => {
  expect([NAME, "Dip Assisted", "Shyby s dopomocí"].every(isHelped)).toBe(true)
  expect(["Pull-up", "Dips (Chest)", "Chin Up", "Push-up"].every((name) => canBeHelped(name) && !isHelped(name))).toBe(true)
  expect(["Bench Press (Barbell)", "Hip Thrust", "Dipping Bird"].some(canBeHelped)).toBe(false)
})

test("written down", () => {
  expect(formatSets([helped(20)])).toBe("3×8 · dopomoc 20 kg")
  expect(formatSets([helped(20)], "imperial")).toBe("3×8 · dopomoc 44,1 lb")
  expect(formatSets([{ ...helped(20), sets: 1 }, { ...helped(15), sets: 1 }]).replaceAll("\u00a0", " ")).toBe("1×8 · dopomoc 20 kg + 1×8 · dopomoc 15 kg")
})

test("help is not lifted, and more of it isn't a record", () => {
  const log = [on("2026-12-08", helped(40)), on("2026-12-01", helped(20))]
  expect(workoutVolume(log[0])).toBe(0)
  expect(standingRecords(log).size).toBe(0)
  expect(personalRecords(log)).toEqual([])
  expect(oneRepMaxHistory(log, NAME)).toEqual([])
})

describe("less help is better", () => {
  const change = (now, before) => summarizeWorkout(on("2026-12-08", now), [on("2026-12-01", before)]).lifts[0].change
  test("after saving", () => {
    expect(change(helped(15), helped(20))).toBe("up")
    expect(change(helped(25, 12), helped(20))).toBe("down")
    expect(change(helped(20, 9), helped(20))).toBe("up")
    expect(change(helped(20), helped(20))).toBe("same")
    expect(change(helped(0, 3), helped(5))).toBe("up") // the first one alone
    expect(change(helped(5), helped(0, 3))).toBe("down")
  })
  test("in the best sets", () => {
    const sessions = exerciseSessions([on("2026-12-03", helped(30, 7)), on("2026-12-02", helped(10, 4)), on("2026-12-01", helped(20))], NAME)
    expect(bestSets(sessions).map(({ weight, reps }) => [weight, reps])).toEqual([[-10, 4], [-20, 8]])
  })
  test("in the suggestion, until none is left", () => {
    const next = (help, reps, more) => suggestProgression({ ...workingSets([helped(help, reps)]), ...more })
    expect(next(20, 8)).toEqual({ sets: 3, reps: 9, weight: -20, reason: "reps" })
    expect(next(20, 10)).toEqual({ sets: 3, reps: 6, weight: -17.5, reason: "help" })
    expect(next(2.5, 10)).toEqual({ sets: 3, reps: 6, weight: 0, reason: "help" })
    expect(next(20, 8, { reserve: 0 })).toMatchObject({ reps: 8, weight: -20, reason: "limit" })
  })
  test("when it is stuck, the lighter workout has more help", () => {
    const log = ["2026-11-29", "2026-11-22", "2026-11-15", "2026-11-08", "2026-11-01"].map((date) => on(date, helped(20)))
    const sessions = exerciseSessions(log, NAME)
    expect(liftProgress(sessions, { on: new Date(2026, 11, 1) }).stalled).toBe(true)
    expect(lighterWorkout(workingSets(sessions[0].entries), "metric")).toEqual({ sets: 2, reps: 8, weight: -22.5 })
  })
})

describe("import", () => {
  test.each(["cs", "en"])("CSV in %s and back", (language) => {
    expect(csvToWorkouts(workoutsToCsv([on("2026-12-01", helped(17.5))], { language })).workouts[0].exercises).toEqual([{ name: NAME, sets: 3, reps: 8, weight: -17.5 }])
  })
  test("a file imported when such sets were left out isn't added again", () => {
    const w = on("2026-12-01", helped(20), { name: "Row", sets: 3, reps: 8, weight: 60 })
    expect(planImport([w], [on("2026-12-01", w.exercises[1])]).duplicates).toBe(1)
  })
})

describe("from before there was help", () => {
  const old = on("2026-12-01", { ...helped(20), weight: 20 }, { name: "Row", sets: 3, reps: 8, weight: 60 })
  test("the weight of such a name is read as help, and what is stored is known", () => {
    const read = readableWorkout(old)
    expect(read.exercises.map((ex) => ex.weight)).toEqual([-20, 60])
    expect(workoutVolume(read)).toBe(1440)
    expect(versionOf(read)).toEqual(versionOf(old))
    expect(readableWorkout(read)).toBe(read)
  })
  test("a template too, once", () => {
    const template = normalizeTemplate({ name: "T", type: "pull", exercises: old.exercises })
    expect(template.exercises.map((ex) => ex.weight)).toEqual([-20, 60])
    expect(normalizeTemplate(template)).toEqual(template)
  })
  test("the file it came from isn't added again", () => {
    expect(planImport([old], [readableWorkout(old)])).toEqual({ fresh: [], duplicates: 1 })
    expect(planImport([old], [old]).duplicates).toBe(1)
    const only = on("2026-12-02", { ...helped(20), weight: 20 })
    expect(planImport([only], [only]).duplicates).toBe(1)
    expect(planImport([only], [readableWorkout(only)]).duplicates).toBe(1)
  })
})
