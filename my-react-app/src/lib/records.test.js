import { describe, test, expect } from "vitest"
import { beats, bestLifts, groupRecord, recordLabel, standingRecords } from "./records"

const workout = (id, date, ...exercises) => ({
  id,
  date,
  exercises: exercises.map(([name, sets, reps, weight]) => ({ name, sets, reps, weight })),
})
const plain = (map) => Object.fromEntries([...map].map(([id, entries]) => [id, Object.fromEntries(entries)]))

describe("standingRecords", () => {
  test("marks only where a record stands now, and only once an earlier day was beaten", () => {
    const log = [
      workout("c", "2026-12-15", ["squat ", 3, 5, 110], ["Dips", 3, 8, 0]),
      workout("b", "2026-12-08", ["Squat", 3, 5, 105], ["Curl", 3, 8, 20]),
      workout("a", "2026-12-01", ["Squat", 3, 5, 100]),
    ]
    expect(plain(standingRecords(log))).toEqual({ c: { 0: "weight" } })
  })

  test("the heaviest weight and the best estimate can be in different entries", () => {
    const log = [
      workout("a", "2026-12-01", ["Bench", 3, 5, 80]),
      workout("b", "2026-12-08", ["Bench", 1, 1, 90], ["Bench", 3, 8, 85]),
    ]
    expect(plain(standingRecords(log))).toEqual({ b: { 0: "weight", 1: "e1rm" } })
  })

  test("sets of the first day don't beat each other; a tie stays with the earlier day", () => {
    const first = workout("a", "2026-12-01", ["Bench", 3, 5, 80], ["Bench", 3, 5, 85])
    expect(plain(standingRecords([first]))).toEqual({})
    expect(plain(standingRecords([workout("b", "2026-12-08", ["Bench", 3, 5, 85]), first]))).toEqual({})
  })

  test("two sets of one day over an earlier day: the heavier one is the record", () => {
    const log = [workout("b", "2026-12-08", ["Bench", 3, 5, 85], ["Bench", 3, 5, 90]), workout("a", "2026-12-01", ["Bench", 3, 5, 80])]
    expect(plain(standingRecords(log))).toEqual({ b: { 1: "weight" } })
  })

  test("more than ten reps give no estimate, but the weight counts", () => {
    const log = [workout("a", "2026-12-01", ["Bench", 3, 5, 80]), workout("b", "2026-12-02", ["Bench", 3, 12, 82])]
    expect(plain(standingRecords(log))).toEqual({ b: { 0: "weight" } })
  })

  test("broken data is skipped", () => {
    const log = [null, { id: 1, date: "nope", exercises: [{ name: "A", weight: 5, reps: 5 }] }, { id: 2, date: "2026-12-01", exercises: [null, { name: "A", weight: "x" }] }, { id: 3, date: "2026-12-02" }]
    expect(plain(standingRecords(log))).toEqual({})
    expect(plain(standingRecords(undefined))).toEqual({})
  })
})

describe("bestLifts and beats", () => {
  const log = [workout("a", "2026-12-01", ["Bench", 3, 5, 80], ["Bench", 1, 12, 82.5]), workout("b", "2026-12-08", ["bench", 3, 5, 90])]

  test("the best up to a date", () => {
    expect(bestLifts(log, " BENCH ", { onOrBefore: "2026-12-07" })).toEqual({ weight: 82.5, e1rm: 93.3, e1rmWeight: 80 })
    expect(bestLifts(log, "Bench")).toEqual({ weight: 90, e1rm: 105, e1rmWeight: 90 })
    expect(bestLifts(log, "Row")).toBeNull()
    expect(bestLifts(log, "")).toBeNull()
  })

  test("what beats it", () => {
    const best = { weight: 90, e1rm: 105 }
    expect(beats({ weight: 92.5, reps: 1 }, best)).toBe("weight")
    expect(beats({ weight: 90, reps: 6 }, best)).toBe("e1rm")
    expect(beats({ weight: 90, reps: 5 }, best)).toBeNull()
    expect(beats({ weight: 0, reps: 5 }, best)).toBeNull()
    expect(beats({ weight: 100, reps: 5 }, null)).toBeNull()
    expect(beats({ weight: 80, reps: 5 }, { weight: 82, e1rm: null })).toBeNull()
  })

  test("the same weight rounded by the form isn't a record", () => {
    // 100 kg shows as 220.5 lb, which is saved as 100.02 kg; 61.25 kg shows as 61.3 kg.
    for (const [kg, again] of [[100, 100.02], [61.25, 61.3]]) {
      const first = workout("a", "2026-12-01", ["Row", 3, 10, kg])
      const second = workout("b", "2026-12-08", ["Row", 3, 10, again])
      expect(beats(second.exercises[0], bestLifts([first], "Row"))).toBeNull()
      expect(plain(standingRecords([second, first]))).toEqual({})
    }
  })

  test("one more repetition with a light weight is a record too", () => {
    for (const [kg, again] of [[4, 4], [61.25, 61.3]]) {
      const first = workout("a", "2026-12-01", ["Raise", 3, 8, kg])
      const second = workout("b", "2026-12-08", ["Raise", 3, 9, again])
      expect(beats(second.exercises[0], bestLifts([first], "Raise"))).toBe("e1rm")
      expect(plain(standingRecords([second, first]))).toEqual({ b: { 0: "e1rm" } })
    }
  })

  test("labels", () => {
    expect([recordLabel("weight"), recordLabel("e1rm")]).toEqual(["Rekord", "Rekord 1RM"])
  })
})

describe("groupRecord", () => {
  test("a record of any entry of the exercise, a weight before an estimate", () => {
    const group = { start: 2, entries: [{}, {}, {}] }
    expect(groupRecord(new Map([[2, "e1rm"], [4, "weight"]]), group)).toBe("weight")
    expect(groupRecord(new Map([[3, "e1rm"], [5, "weight"]]), group)).toBe("e1rm")
    expect(groupRecord(undefined, group)).toBeUndefined()
  })
})
