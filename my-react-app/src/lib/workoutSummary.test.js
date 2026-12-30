import { describe, expect, test } from "vitest"
import { summarizeWorkout } from "./workoutSummary"

const ex = (name, sets, reps, weight) => ({ name, sets, reps, weight })
const workout = (id, date, exercises, type = "push") => ({ id, date, type, exercises })
const LOG = [workout("b", "2026-12-08", [ex("Bench", 3, 5, 100), ex("Dips", 3, 10, 0)]), workout("a", "2026-12-01", [ex("Bench", 3, 5, 95)])]
const today = (...exercises) => workout("new", "2026-12-15", exercises)
const lift = (workoutNow, log = LOG, goals) => summarizeWorkout(workoutNow, log, goals).lifts[0]

describe("summarizeWorkout", () => {
  test("counts working sets, and compares with the last one of the same type", () => {
    const warmup = { name: "Bench", sets: 0, warmupSets: 2, reps: 10, weight: 20 }
    const log = [...LOG, workout("legs", "2026-12-12", [ex("Squat", 5, 5, 200)], "legs")]
    expect(summarizeWorkout(today(warmup, ex("Bench", 3, 5, 100), ex("Dips", 2, 8, 0)), log)).toMatchObject({ sets: 5, volume: 1500, previous: { date: "2026-12-08", volume: 1500 } })
    expect(summarizeWorkout(today(ex("Bench", 1, 5, 50)), []).previous).toBeNull()
  })

  test("better, the same or worse than last time, by the best set", () => {
    const change = (...sets) => lift(today(...sets)).change
    expect([change(ex("bench ", 1, 6, 100)), change(ex("Bench", 1, 5, 100.1)), change(ex("Bench", 5, 5, 97.5)), change(ex("Bench", 1, 12, 90))]).toEqual(["up", "same", "down", "up"])
    expect([change(ex("Dips", 1, 11, 0)), change(ex("Dips", 3, 9, 0))]).toEqual(["up", "down"])
    // By the formula: 100×5 is 116.7, 90×9 is 117 and 90×8 is 114; 0.5 % either way is the same.
    expect([change(ex("Bench", 1, 10, 90)), change(ex("Bench", 1, 9, 90)), change(ex("Bench", 1, 8, 90)), change(ex("Bench", 1, 1, 116))]).toEqual(["up", "same", "down", "down"])
    expect(change(ex("Bench", 1, 1, 120))).toBe("up")
    // With a belt this time: nothing to compare. A new exercise neither.
    expect([change(ex("Dips", 3, 5, 20)), change(ex("Squat", 3, 5, 100))]).toEqual([null, null])
  })

  test("a record says what it was before; the first time is none", () => {
    expect(lift(today(ex("Bench", 1, 1, 110))).record).toEqual({ kind: "weight", was: 100 })
    expect(lift(today(ex("Bench", 1, 8, 100))).record).toEqual({ kind: "e1rm", was: 116.7 })
    expect(lift(today(ex("Bench", 1, 5, 80), ex("Bench", 1, 5, 105))).record).toEqual({ kind: "weight", was: 100 })
    expect(lift(today(ex("Bench", 3, 5, 100))).record).toBeNull()
    expect(lift(today(ex("Squat", 3, 5, 100))).record).toBeNull()
  })

  test("a goal only when this workout reached it", () => {
    const goals = { bench: { weight: 105, reps: 3 } }
    expect(lift(today(ex("Bench", 1, 3, 105)), LOG, goals).goal).toEqual(goals.bench)
    expect(lift(today(ex("Bench", 1, 2, 105)), LOG, goals).goal).toBeNull()
    expect(lift(today(ex("Bench", 1, 3, 105)), [...LOG, workout("c", "2026-12-10", [ex("Bench", 1, 3, 110)])], goals).goal).toBeNull()
  })

  test("a workout written down later is compared with what came before it, and one done in two parts is one exercise", () => {
    const old = workout("new", "2026-12-05", [ex("Bench", 1, 5, 97.5), ex("Dips", 1, 5, 0), ex("Bench", 1, 5, 90)])
    const summary = summarizeWorkout(old, LOG)
    expect(summary.lifts.map((l) => [l.name, l.entries.length, l.before?.date ?? null])).toEqual([["Bench", 2, "2026-12-01"], ["Dips", 1, null]])
    expect(summary.lifts[0].record).toEqual({ kind: "weight", was: 95 })
  })

  test("the second workout of a day is compared with the first", () => {
    const morning = { ...today(ex("Bench", 1, 5, 102.5)), id: "morning" }
    const summary = summarizeWorkout(today(ex("Bench", 1, 5, 105)), [morning, ...LOG])
    expect([summary.previous.date, summary.lifts[0].before.entries[0].weight]).toEqual(["2026-12-15", 102.5])
  })

  test("only a note, only warm-ups or damaged sets: nothing to say, and no crash", () => {
    for (const exercises of [[], null, [{ name: "Bench", sets: 0, warmupSets: 1, reps: 5, weight: 50 }]]) {
      expect(summarizeWorkout({ ...today(), exercises }, LOG)).toMatchObject({ sets: 0, lifts: [] })
    }
    expect(lift(today({ name: "Bench", sets: 1, reps: "x", weight: null })).change).toBeNull()
  })
})
