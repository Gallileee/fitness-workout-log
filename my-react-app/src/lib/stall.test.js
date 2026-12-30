import { describe, expect, test } from "vitest"
import { liftProgress, lighterWorkout } from "./stall"
import { exerciseSessions } from "./exerciseHistory"
import { workingSets } from "./setLog"
import { fromDisplayWeight, toDisplayWeight } from "./preferences"

const iso = (day) => new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10)
const local = (day) => new Date(2026, 0, 1 + day)
const set = (sets, reps, weight) => ({ name: "Squat", sets, reps, weight })
// Each item: the entries of one session, `every` days apart, or [day, ...entries].
function log(items, every = 7) {
  return items.map((item, i) => {
    const [day, ...entries] = typeof item[0] === "number" ? item : [i * every, ...item]
    return { id: i, date: iso(day), type: "legs", exercises: entries }
  })
}
function progress(items, { every = 7, on } = {}) {
  const workouts = log(items, every)
  const last = Math.max(...workouts.map((w) => (Date.parse(w.date) - Date.UTC(2026, 0, 1)) / 86_400_000))
  return liftProgress(exerciseSessions(workouts, "Squat"), { on: local(on ?? last) })
}
const SAME = [set(3, 5, 100)]
const times = (n, item) => Array(n).fill(item)

describe("liftProgress", () => {
  test("stuck at the fourth session in a row that wasn't better", () => {
    expect(progress(times(4, SAME))).toMatchObject({ stalled: false, attempts: 3 })
    expect(progress(times(5, SAME))).toMatchObject({ stalled: true, attempts: 4, betterOn: iso(0) })
  })

  test("not within two weeks, however often it is trained", () => {
    expect(progress(times(5, SAME), { every: 3 })).toMatchObject({ stalled: false, attempts: 4 })
    expect(progress(times(6, SAME), { every: 3 })).toMatchObject({ stalled: true, attempts: 5 })
  })

  test("one more repetition, more weight, a heavy single or one more set are progress", () => {
    for (const better of [[set(1, 6, 100), set(2, 5, 100)], [set(3, 3, 102.5)], [...SAME, set(1, 1, 110)], [set(4, 5, 100)]]) {
      expect(progress([...times(4, SAME), better])).toMatchObject({ stalled: false, attempts: 0, betterOn: iso(28) })
    }
  })

  test("fewer repetitions, warm-ups and weights rounded to 0.1 kg aren't", () => {
    const warmup = { name: "Squat", sets: 0, warmupSets: 3, reps: 20, weight: 60 }
    const items = [[set(3, 5, 61.25)], [set(3, 5, 61.3)], [set(2, 5, 61.25), set(1, 4, 61.25)], [warmup, set(3, 5, 61.25)], [set(3, 5, 61.3)]]
    expect(progress(items)).toMatchObject({ stalled: true, attempts: 4 })
  })

  test("a lighter session clears the count, and says what came before it", () => {
    const after = progress([...times(5, SAME), [set(2, 5, 90)]])
    expect(after).toMatchObject({ stalled: false, attempts: 0, lighter: true, before: SAME })
    expect(progress([...times(5, SAME), [set(2, 5, 90)], SAME])).toMatchObject({ stalled: false, attempts: 1, lighter: false, before: null })
    // Staying with the lower weight is a new normal, not a rest.
    expect(progress([...times(5, SAME), [set(3, 5, 90)], [set(3, 5, 90)]])).toMatchObject({ lighter: false, attempts: 1 })
  })

  test("an ordinary session after a day of heavy singles isn't a lighter one", () => {
    expect(progress([SAME, [set(1, 1, 120)], SAME])).toMatchObject({ lighter: false, before: null, attempts: 1 })
  })

  test("after a break over three weeks the old bests don't count", () => {
    const items = [...times(3, [set(3, 5, 120)]).map((s, i) => [i * 7, ...s]), [36, set(3, 5, 80)], [43, set(3, 5, 85)], [50, set(3, 5, 90)], [57, set(3, 5, 95)], [64, set(3, 5, 97.5)]]
    expect(progress(items)).toMatchObject({ stalled: false, attempts: 0, lighter: false })
    expect(progress([...times(3, SAME).map((s, i) => [i * 7, ...s]), [35, ...SAME], [42, ...SAME]])).toMatchObject({ attempts: 4 })
  })

  test("says nothing about a lift left alone for four weeks", () => {
    expect(progress(times(5, SAME), { on: 28 + 28 }).stalled).toBe(true)
    expect(progress(times(5, SAME), { on: 28 + 29 }).stalled).toBe(false)
  })

  test("without a weight the repetitions count", () => {
    expect(progress(times(5, [set(3, 8, 0)])).stalled).toBe(true)
    expect(progress([...times(4, [set(3, 8, 0)]), [set(1, 9, 0), set(2, 7, 0)]])).toMatchObject({ stalled: false, attempts: 0 })
  })

  test("nothing, one session, only warm-ups or no date", () => {
    const none = { stalled: false, attempts: 0, betterOn: null, lighter: false, before: null }
    expect(liftProgress([], { on: local(0) })).toEqual(none)
    expect(progress([[{ name: "Squat", sets: 0, warmupSets: 1, reps: 5, weight: 50 }]])).toEqual(none)
    expect(progress([SAME])).toEqual({ ...none, betterOn: iso(0) })
    expect(liftProgress(exerciseSessions([{ id: 1, date: "", exercises: SAME }], "Squat"), { on: local(0) })).toEqual(none)
  })

  test("someone who gets better at least every third session is never stuck, over 1,000 random logs", () => {
    let seed = 11
    const random = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
    for (let round = 0; round < 1000; round++) {
      let weight = 40 + 2.5 * random(30)
      let reps = 5
      let day = 0
      let since = 0
      const items = Array.from({ length: 5 + random(30) }, () => {
        day += 2 + random(12)
        if (++since === 3 || random(3) === 0) {
          since = 0
          if (random(2)) weight += 2.5
          else reps += 1
          return [day, set(3, reps, weight)]
        }
        return [day, set(2, reps, weight), set(1, Math.max(1, reps - random(3)), weight)]
      })
      for (let end = 1; end <= items.length; end++) expect(progress(items.slice(0, end)).stalled).toBe(false)
    }
  })

  test("following the advice once clears it", () => {
    for (const [sets, reps, weight] of [[3, 5, 100], [4, 8, 22.5], [5, 5, 182.5], [3, 10, 5]]) {
      const stuck = times(5, [set(sets, reps, weight)])
      const advice = lighterWorkout(workingSets(stuck[0]), "metric")
      expect(progress([...stuck, [set(advice.sets, advice.reps, advice.weight)]])).toMatchObject({ stalled: false, lighter: true })
    }
  })
})

describe("lighterWorkout", () => {
  test("is light enough to count as a rest from any weight, and not much lighter than that needs", () => {
    for (const [units, step] of [["metric", 1.25], ["imperial", 2.5]]) {
      for (let shown = step; shown <= 700; shown += step) {
        const kg = fromDisplayWeight(shown, units)
        const { sets, reps, weight } = lighterWorkout({ sets: 3, reps: 5, weight: kg }, units)
        expect([units, shown, progress([[set(3, 5, kg)], [set(sets, reps, weight)]]).lighter]).toEqual([units, shown, true])
        const plates = units === "imperial" ? 5 : 2.5
        expect(toDisplayWeight(weight, units)).toBeGreaterThan(shown * 0.9 - plates - 0.1)
      }
    }
  })

  test("one set less and 90 % of the weight, down to what the gym has", () => {
    expect(lighterWorkout({ sets: 4, reps: 6, weight: 87.5 }, "metric")).toEqual({ sets: 3, reps: 6, weight: 77.5 })
    expect(lighterWorkout({ sets: 3, reps: 5, weight: 100 }, "metric")).toEqual({ sets: 2, reps: 5, weight: 90 })
  })

  test("at least two sets, or the only one", () => {
    expect(lighterWorkout({ sets: 2, reps: 5, weight: 100 }, "metric").sets).toBe(2)
    expect(lighterWorkout({ sets: 1, reps: 5, weight: 100 }, "metric").sets).toBe(1)
  })

  test("in pounds, by five", () => {
    // 220 lb -> 198 -> 195 lb
    expect(lighterWorkout({ sets: 3, reps: 5, weight: 99.79 }, "imperial").weight).toBeCloseTo(195 * 0.45359237, 1)
  })

  test("weights too small to take 10 % off by steps still get lighter, and none stays none", () => {
    expect(lighterWorkout({ sets: 3, reps: 12, weight: 2.5 }, "metric").weight).toBe(2.25)
    expect(lighterWorkout({ sets: 3, reps: 8, weight: 0 }, "metric")).toEqual({ sets: 2, reps: 8, weight: 0 })
  })
})
