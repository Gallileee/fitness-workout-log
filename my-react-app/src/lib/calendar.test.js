import { describe, expect, test } from "vitest"
import { monthLabels, trainingCalendar } from "./calendar"

const today = new Date(2026, 11, 30) // Wednesday
const workout = (date, sets = 10, type = "push") => ({ date, type, exercises: [{ name: "Bench", sets, reps: 5, weight: 100 }] })
const calendar = (workouts, weeks = 4) => trainingCalendar(workouts, { today, weeks })
const day = (result, date) => result.weeks.flatMap((week) => week.days).find((d) => d?.date === date)

describe("trainingCalendar", () => {
  test("whole weeks from Monday, this one last, and nothing after today", () => {
    const { weeks } = calendar([], 3)
    expect(weeks.map((week) => week.start)).toEqual(["2026-12-14", "2026-12-21", "2026-12-28"])
    expect(weeks[2].days.map((d) => d?.date ?? null)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", null, null, null, null])
  })

  test("the days are right over a change to and from daylight saving", () => {
    const { weeks } = trainingCalendar([], { today: new Date(2026, 10, 1), weeks: 35 })
    const dates = weeks.flatMap((week) => week.days.map((d) => d.date))
    expect(new Set(dates).size).toBe(35 * 7)
    expect([dates[0], dates.at(-1)]).toEqual(["2026-03-02", "2026-11-01"])
  })

  test("two workouts in a day are one day; warm-ups and what isn't in the weeks don't count", () => {
    const warmup = { name: "Bench", sets: 0, warmupSets: 3, reps: 5, weight: 50 }
    const result = calendar([workout("2026-12-28", 4), { ...workout("2026-12-28", 6, "core"), exercises: [warmup, ...workout("x", 6).exercises] }, workout("2026-01-01"), workout("2026-12-31"), workout("")])
    expect(day(result, "2026-12-28")).toEqual({ date: "2026-12-28", types: ["push", "core"], sets: 10, volume: 5000, level: 4 })
    expect(result.count).toBe(2)
  })

  test("the shade is next to the lifter's own big days, and a marathon doesn't make the others pale", () => {
    const usual = Array.from({ length: 19 }, (_, i) => workout(`2026-12-${String(i + 7).padStart(2, "0")}`, i % 2 ? 20 : 10))
    const result = calendar([...usual, workout("2026-12-28", 90)])
    expect(["2026-12-07", "2026-12-08", "2026-12-28", "2026-12-29"].map((date) => day(result, date).level)).toEqual([2, 4, 4, 0])
    // Only a note, or damaged sets: still a day that was trained.
    expect(day(calendar([{ date: "2026-12-29", type: "other", exercises: null }]), "2026-12-29").level).toBe(1)
  })

  test("today counts", () => {
    expect(day(calendar([workout("2026-12-30", 4)]), "2026-12-30")).toMatchObject({ sets: 4, level: 4 })
  })

  test("days are put in order by their number of sets", () => {
    const sizes = [100, 9, 80, 8, 70, 60, 50, 40, 30, 20]
    const result = calendar(sizes.map((sets, i) => workout(`2026-12-${10 + i}`, sets)))
    // The 90th percentile is 80, so 40 is a half.
    expect(["2026-12-10", "2026-12-12", "2026-12-17", "2026-12-13"].map((date) => day(result, date).level)).toEqual([4, 4, 2, 1])
  })

  test("how often, and the longest time without", () => {
    const result = calendar(["2026-12-14", "2026-12-16", "2026-12-28"].map((date) => workout(date)))
    expect(result.longestGap).toBe(11)
    expect(result.perWeek).toBeCloseTo(3 / (17 / 7)) // from Monday 14 to Wednesday 30 December
    expect(calendar([])).toMatchObject({ count: 0, perWeek: 0, longestGap: 0 })
  })

  test("months are named over the week of their first day, and the first one only with room for its name", () => {
    const labels = (date, weeks) => monthLabels(trainingCalendar([], { today: date, weeks }).weeks)
    // From Monday 16 November: 1 December comes two weeks later.
    expect(labels(today, 7)).toEqual([null, null, "2026-12-01", null, null, null, null])
    expect(labels(today, 8)).toEqual(["2026-11-09", null, null, "2026-12-01", null, null, null, null])
    // 1 January 2027 is in the last week.
    expect(labels(new Date(2027, 0, 1), 5)).toEqual(["2026-12-01", null, null, null, null])
  })
})
