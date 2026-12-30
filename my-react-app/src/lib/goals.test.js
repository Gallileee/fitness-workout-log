import { beforeEach, describe, expect, test } from "vitest"
import { goalFor, goalProgress, goalsKey, isReached, loadGoals, reaches, saveGoal } from "./goals"
import { exerciseSessions } from "./exerciseHistory"
import { estimateOneRepMax, oneRepMaxHistory } from "./stats"

const iso = (day) => new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10)
const local = (day) => new Date(2026, 0, 1 + day)
const dayOf = (date) => (Date.parse(date) - Date.UTC(2026, 0, 1)) / 86_400_000
// [day, weight, reps] each
const log = (items) => items.map(([day, weight, reps = 5], id) => ({ id, date: iso(day), type: "legs", exercises: [{ name: "Squat", sets: 3, reps, weight }] }))
const progress = (items, goal, on = Math.max(...items.map(([day]) => day))) => {
  const workouts = log(items)
  return goalProgress(exerciseSessions(workouts, "squat"), oneRepMaxHistory(workouts, "squat"), goal, { on: local(on) })
}
const weekly = (n, weightOf) => Array.from({ length: n }, (_, week) => [week * 7, weightOf(week)])

describe("keeping goals", () => {
  beforeEach(() => localStorage.clear())

  test("one for each exercise, in any letters, for each user", () => {
    expect(saveGoal(localStorage, "me", " Squat ", { weight: 120, reps: 5 })).toEqual({ squat: { weight: 120, reps: 5 } })
    saveGoal(localStorage, "me", "Bench", { weight: 100, reps: 1 })
    expect(goalFor(loadGoals(localStorage, "me"), "SQUAT")).toEqual({ weight: 120, reps: 5 })
    expect(loadGoals(localStorage, "someone else")).toEqual({})
    expect(saveGoal(localStorage, "me", "squat", null)).toEqual({ bench: { weight: 100, reps: 1 } })
  })

  test("damaged ones are left out, and a name like that of an object's own part is just a name", () => {
    localStorage.setItem(goalsKey("me"), '{"a":{"weight":"x","reps":5},"b":{"weight":50,"reps":11},"c":{"weight":50,"reps":1.5},"d":null,"e":{"weight":60,"reps":3,"x":1}}')
    expect(loadGoals(localStorage, "me")).toEqual({ e: { weight: 60, reps: 3 } })
    for (const text of ["[]", "null", "{", "5"]) {
      localStorage.setItem(goalsKey("me"), text)
      expect(loadGoals(localStorage, "me")).toEqual({})
    }
    expect(goalFor({}, "constructor")).toBeNull()
    expect(goalFor(undefined, "squat")).toBeNull()
  })

  test("the limits of a goal, and of a set that reaches it", () => {
    const kept = (weight, reps) => goalFor(saveGoal(localStorage, "me", "x", { weight, reps }) && loadGoals(localStorage, "me"), "x") !== null
    expect([kept(1000, 10), kept(0.5, 1), kept(1000.1, 1), kept(0, 5), kept(-5, 5), kept(100, 0)]).toEqual([true, true, false, false, false, false])
    const goal = { weight: 100, reps: 5 }
    expect([[100, 5], [99.95, 5], [99.9, 5], [120, 4], [100, 6]].map(([weight, reps]) => reaches({ weight, reps }, goal))).toEqual([true, true, false, false, true])
    const single = (sets) => [{ date: "2026-01-01", entries: [{ sets, reps: 5, weight: 100 }] }]
    expect([isReached(single(1), goal), isReached(single(0), goal), isReached([], goal)]).toEqual([true, false, false])
  })

  test("says when the browser can't keep them", () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("full") } }
    expect(saveGoal(full, "me", "squat", { weight: 100, reps: 1 })).toBeNull()
    expect(saveGoal(undefined, "me", "squat", { weight: 100, reps: 1 })).toBeNull()
  })
})

describe("when a goal could be reached", () => {
  test("reached: the first day with at least that weight and that many repetitions, not an estimate", () => {
    expect(progress([[0, 100], [7, 110, 8], [14, 120], [21, 125]], { weight: 120, reps: 5 })).toMatchObject({ state: "reached", date: iso(14) })
    // 110 × 8 is estimated at 139 kg, and nobody has lifted 130 yet.
    expect(progress([[0, 100], [7, 110, 8]], { weight: 130, reps: 1 }).state).not.toBe("reached")
    // Typed as 61.25 and kept as 61.3, or the other way round.
    expect(progress([[0, 61.25]], { weight: 61.3, reps: 5 }).state).toBe("reached")
  })

  test("a warm-up doesn't reach anything", () => {
    const workouts = [{ id: 1, date: iso(0), exercises: [{ name: "Squat", sets: 0, warmupSets: 1, reps: 5, weight: 200 }] }]
    expect(goalProgress(exerciseSessions(workouts, "Squat"), [], { weight: 100, reps: 1 }, { on: local(1) }).state).toBe("few")
  })

  test("too little training, a break or a lift left alone give no date", () => {
    const goal = { weight: 150, reps: 1 }
    expect(progress(weekly(5, (w) => 100 + 2.5 * w), goal).state).toBe("few")
    expect(progress(weekly(12, (w) => 100 + w), goal, 77 + 29).state).toBe("old")
    const back = [...weekly(8, (w) => 100 + w), [80, 80], [87, 85], [94, 90]]
    expect(progress(back, goal).state).toBe("few")
  })

  test("exactly how much training is enough", () => {
    const goal = { weight: 150, reps: 1 }
    const days = (...list) => list.map((day, i) => [day, 100 + i])
    const state = (items, on) => progress(items, goal, on).state
    expect(state(days(0, 5, 10, 15, 20, 28))).toBe("open") // six in four weeks
    expect(state(days(0, 5, 10, 15, 20, 27))).toBe("few")
    expect(state(days(0, 7, 14, 21, 28))).toBe("few")
    expect(state(days(0, 5, 10, 15, 20, 28), 56)).toBe("open") // four weeks ago to the day
    expect(state(days(0, 5, 10, 15, 20, 28), 57)).toBe("old")
    expect(state(days(0, 5, 10, 31, 36, 41))).toBe("open") // three weeks off isn't a break yet
    expect(state(days(0, 5, 10, 32, 37, 42))).toBe("few")
  })

  test("the dates of one log, so that a changed constant is noticed, and none before tomorrow", () => {
    const log = weekly(13, (w) => 100 + 1.5 * w - (w % 3 === 1 ? 2 : 0))
    expect(progress(log, { weight: 122.5, reps: 5 })).toEqual({ state: "range", needed: 142.9, level: expect.closeTo(137.5, 0), from: iso(98), to: iso(126) })
    const later = progress(log, { weight: 119, reps: 5 }, 84 + 27)
    expect(dayOf(later.from)).toBe(84 + 28)
    // Older weeks don't count: a year of nothing before changes no date.
    const longer = [...weekly(40, () => 60).map(([day, weight]) => [day - 280, weight]), ...log]
    expect(progress(longer, { weight: 122.5, reps: 5 })).toEqual(progress(log, { weight: 122.5, reps: 5 }))
  })

  test("reached on the earliest day, whatever the order of the log", () => {
    const set = [{ sets: 1, reps: 5, weight: 100 }]
    const sessions = ["2026-03-01", "2026-01-05", "2026-02-01"].map((date) => ({ date, entries: set }))
    for (const list of [sessions, [...sessions].reverse()]) expect(goalProgress(list, [], { weight: 100, reps: 5 }, { on: local(90) }).date).toBe("2026-01-05")
  })

  test("no progress gives no date, a steady one a range that starts after today", () => {
    expect(progress(weekly(12, () => 100), { weight: 110, reps: 5 }).state).toBe("flat")
    expect(progress(weekly(12, (w) => 120 - w), { weight: 130, reps: 5 }).state).toBe("flat")
    // 2.5 kg every two weeks: 5 kg more takes four weeks at least.
    const steady = progress(weekly(12, (w) => 100 + 2.5 * Math.floor(w / 2)), { weight: 117.5, reps: 5 })
    expect(steady.state).toBe("range")
    expect(dayOf(steady.from)).toBeGreaterThan(77)
    expect(dayOf(steady.from)).toBeLessThanOrEqual(77 + 28)
    expect(dayOf(steady.to)).toBeGreaterThanOrEqual(77 + 28)
    expect(steady.needed).toBe(estimateOneRepMax(117.5, 5))
  })

  test("ready when the estimate is there and only the set isn't, whether or not it still rises", () => {
    expect(progress(weekly(12, () => 100), { weight: 110, reps: 1 })).toMatchObject({ state: "ready", needed: 110, level: 116.7 })
    expect(progress(weekly(12, (w) => 100 + w), { weight: 115, reps: 1 }).state).toBe("ready")
  })

  test("a far goal has only the earliest day", () => {
    const far = progress(weekly(12, (w) => 100 + w), { weight: 160, reps: 5 })
    expect(far).toMatchObject({ state: "open" })
    expect(far.to).toBeUndefined()
    expect(dayOf(far.from)).toBeGreaterThan(77 + 200)
  })

  test("holds for simulated lifters: hardly anyone is there before the first day, and most by the last one", () => {
    let seed = 5
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296
    }
    const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
    // Two years: fast at first, then slower, some stop altogether. Bad days, lighter weeks, a holiday.
    function lifter() {
      const start = 40 + random() * 120
      const gain = start * (random() < 0.25 ? 0.03 + random() * 0.07 : 0.1 + random() * 0.6)
      const slowing = 7 * (8 + random() * 40)
      const spread = 0.008 + random() * 0.02
      const perWeek = 1 + Math.floor(random() * 2)
      const stops = random() < 0.25 ? 60 + random() * 300 : Infinity
      const holiday = 100 + random() * 300
      const days = []
      for (let d = 0; d < 728; d += 7 / perWeek) {
        const day = Math.round(d + random() * 1.5)
        if (random() < 0.1 || (day > holiday && day < holiday + 14)) continue
        let e1rm = (start + gain * (1 - Math.exp(-Math.min(day, stops) / slowing))) * (1 - Math.abs(normal()) * spread)
        if (random() < 0.08) e1rm *= 0.8 + random() * 0.1
        days.push({ day, date: iso(day), e1rm: Math.round(e1rm * 10) / 10 })
      }
      return days
    }
    const count = { dated: 0, tooEarly: 0, ranges: 0, late: 0 }
    for (let i = 0; i < 3000; i++) {
      const days = lifter()
      const at = 20 + Math.floor(random() * days.length * 0.55)
      const past = days.slice(0, at)
      const weight = Math.max(...past.map((d) => d.e1rm)) * (1.01 + random() * 0.09)
      const answer = goalProgress([], past, { weight, reps: 1 }, { on: local(past.at(-1).day) })
      if (!answer.from) continue
      const hit = days.slice(at).find((d) => d.e1rm >= weight)?.date ?? "9999"
      count.dated++
      if (hit < answer.from) count.tooEarly++
      if (answer.state === "range") {
        count.ranges++
        if (hit > answer.to) count.late++
      }
    }
    expect(count.ranges).toBeGreaterThan(150)
    expect(count.tooEarly / count.dated).toBeLessThan(0.03)
    expect(count.late / count.ranges).toBeLessThan(0.25)
  })
})
