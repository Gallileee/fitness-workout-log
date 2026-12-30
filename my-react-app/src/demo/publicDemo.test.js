import { expect, test } from "vitest"
import { DEMO_PLAN, halfYear } from "./publicDemo"
import { parseLocalDate } from "../lib/stats"
import { bestSets, exerciseSessions } from "../lib/exerciseHistory"
import { liftProgress } from "../lib/stall"
import { exercises } from "../data/exercises"

const DAYS = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 21 + i)) // a whole week of "todays"

test("half a year that ends yesterday at the latest, whatever day it is", () => {
  for (const today of DAYS) {
    const log = halfYear(today)
    expect(log.length).toBeGreaterThan(60)
    expect(new Set(log.map((w) => w.date)).size).toBe(log.length)
    for (const w of log) {
      const date = parseLocalDate(w.date)
      expect(date < today).toBe(true)
      expect(DEMO_PLAN[(date.getDay() + 6) % 7]).toBe(w.type)
    }
    expect((today - parseLocalDate(log.at(-1).date)) / 86_400_000).toBeGreaterThan(170)
    expect(log).toEqual([...log].sort((a, b) => (a.date < b.date ? 1 : -1)))
  }
})

test("the numbers are the same for everybody", () => {
  expect(halfYear(DAYS[2])).toEqual(halfYear(DAYS[2]))
})

test("it looks like training: known exercises, weights a gym has, progress, and more than one best set", () => {
  const log = halfYear(DAYS[2])
  const known = new Set(Object.values(exercises).flat())
  const entries = log.flatMap((w) => w.exercises)
  expect(entries.filter((e) => !known.has(e.name)).map((e) => e.name)).toEqual([])
  expect(entries.every((e) => e.weight % 1.25 === 0 && e.reps >= 1 && (e.sets >= 1 || e.warmupSets >= 1))).toBe(true)
  expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length)
  for (const name of ["Squat (Barbell Back)", "Bench Press (Barbell)", "Deadlift (Conventional)"]) {
    const sessions = exerciseSessions(log, name)
    const best = bestSets(sessions)
    expect(best.length).toBeGreaterThanOrEqual(3)
    expect(best[0].weight).toBeGreaterThan(sessions.at(-1).entries.at(-1).weight * 1.2)
  }
})

test("one lift is stuck, whatever day it is", () => {
  for (const today of DAYS) {
    const log = halfYear(today)
    const names = [...new Set(log.flatMap((w) => w.exercises.map((e) => e.name)))]
    expect(names.filter((name) => liftProgress(exerciseSessions(log, name), { on: today }).stalled)).toEqual(["Overhead Press (Barbell)"])
  }
})
