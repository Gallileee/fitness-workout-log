import { describe, expect, test } from "vitest"
import { bestSets, exerciseSessions } from "./exerciseHistory"
import { standingRecords } from "./records"

const ex = (name, sets, reps, weight) => ({ name, sets, reps, weight })
const warmup = (name, reps, weight) => ({ name, sets: 0, warmupSets: 1, reps, weight })
const workout = (id, date, ...exercises) => ({ id, date, type: "legs", exercises })
const best = (...workouts) => bestSets(exerciseSessions(workouts, "Squat"))

describe("exerciseSessions", () => {
  test("only the workouts with the exercise, newest first, whatever their order and the letters of the name", () => {
    const log = [
      workout("a", "2026-12-01", ex("Squat", 3, 5, 100)),
      workout("b", "2026-12-08", ex("Deadlift", 3, 5, 120)),
      workout("c", "2026-12-15", ex("Leg Press", 3, 10, 150), ex(" squat ", 3, 5, 105)),
    ]
    expect(exerciseSessions(log, "SQUAT")).toEqual([
      { id: "c", date: "2026-12-15", type: "legs", entries: [log[2].exercises[1]], record: undefined },
      { id: "a", date: "2026-12-01", type: "legs", entries: [log[0].exercises[0]], record: undefined },
    ])
  })

  test("an exercise done twice in a workout is one session, with its warm-ups", () => {
    const sets = [warmup("Squat", 5, 50), ex("Squat", 3, 5, 100)]
    const later = ex("Squat", 1, 12, 60)
    const [session, ...rest] = exerciseSessions([workout("a", "2026-12-01", ...sets, ex("Lunge", 3, 8, 20), later)], "Squat")
    expect(session.entries).toEqual([...sets, later])
    expect(rest).toEqual([])
  })

  test("says which session holds a record, a weight before an estimate", () => {
    const log = [
      workout("a", "2026-12-01", ex("Squat", 3, 5, 100)),
      workout("b", "2026-12-08", ex("Leg Press", 1, 1, 1), ex("Squat", 1, 8, 100), ex("Squat", 1, 1, 110)),
    ]
    expect(exerciseSessions(log, "Squat", standingRecords(log)).map((s) => s.record)).toEqual(["weight", undefined])
  })

  test("a workout without a valid date goes last instead of disappearing", () => {
    const log = [workout("x", "", ex("Squat", 1, 5, 90)), workout("a", "2026-12-01", ex("Squat", 1, 5, 100))]
    expect(exerciseSessions(log, "Squat").map((s) => s.id)).toEqual(["a", "x"])
  })

  test("nothing for an empty name, or a log that isn't there", () => {
    expect(exerciseSessions([workout("a", "2026-12-01", ex("", 1, 5, 100))], " ")).toEqual([])
    expect(exerciseSessions(null, "Squat")).toEqual([])
    expect(exerciseSessions([{ id: "a", date: "2026-12-01", exercises: null }], "Squat")).toEqual([])
  })
})

describe("bestSets", () => {
  test("leaves out a set another one beats in both repetitions and weight", () => {
    expect(best(workout("a", "2026-12-01", ex("Squat", 1, 5, 100), ex("Squat", 1, 3, 95), ex("Squat", 2, 8, 80), ex("Squat", 1, 1, 110)))).toEqual([
      { reps: 1, weight: 110, date: "2026-12-01" },
      { reps: 5, weight: 100, date: "2026-12-01" },
      { reps: 8, weight: 80, date: "2026-12-01" },
    ])
  })

  test("a repeated best stays with the earlier day, also when it was rounded to 0.1 kg", () => {
    expect(best(workout("b", "2026-12-08", ex("Squat", 1, 5, 61.3)), workout("a", "2026-12-01", ex("Squat", 1, 5, 61.25)))).toEqual([
      { reps: 5, weight: 61.25, date: "2026-12-01" },
    ])
  })

  test("the same weight counts once, with the most repetitions", () => {
    expect(best(workout("a", "2026-12-01", ex("Squat", 1, 5, 61.3)), workout("b", "2026-12-08", ex("Squat", 1, 6, 61.25)))).toEqual([
      { reps: 6, weight: 61.25, date: "2026-12-08" },
    ])
  })

  test("warm-ups and entries without sets or repetitions don't count", () => {
    expect(best(workout("a", "2026-12-01", warmup("Squat", 1, 200), ex("Squat", 0, 5, 150), ex("Squat", 1, 0, 150), ex("Squat", 1, "x", 150)))).toEqual([])
  })

  test("without a weight: the most repetitions", () => {
    expect(best(workout("a", "2026-12-01", ex("Squat", 3, 8, 0)), workout("b", "2026-12-08", ex("Squat", 1, 12, "")))).toEqual([
      { reps: 12, weight: 0, date: "2026-12-08" },
    ])
  })

  test("agrees with comparing every set with every other, over random logs", () => {
    let seed = 7
    const random = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
    for (let round = 0; round < 500; round++) {
      const log = Array.from({ length: 1 + random(8) }, (_, i) =>
        workout(i, `2026-12-${String(1 + random(28)).padStart(2, "0")}`, ...Array.from({ length: 1 + random(4) }, () => ex("Squat", 1, 1 + random(12), random(12) * 2.5))),
      )
      const all = log.flatMap((w) => w.exercises)
      const unbeaten = all.filter((s) => !all.some((o) => o.reps >= s.reps && o.weight >= s.weight && (o.reps > s.reps || o.weight > s.weight)))
      const expected = [...new Set(unbeaten.map((s) => `${s.reps}×${s.weight}`))].sort()
      const got = best(...log)
      expect(got.map((s) => `${s.reps}×${s.weight}`).sort()).toEqual(expected)
      for (const s of got) {
        const days = log.filter((w) => w.exercises.some((e) => e.reps === s.reps && e.weight === s.weight)).map((w) => w.date)
        expect(s.date).toBe(days.sort()[0])
      }
    }
  })
})
