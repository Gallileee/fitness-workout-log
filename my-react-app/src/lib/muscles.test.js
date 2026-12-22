import { describe, test, expect } from "vitest"
import { MUSCLES, assignedIn, firstWeek, muscleTrend, muscleTrends, musclesFor, targetZone, weeklyMuscleSets } from "./muscles.js"
import { exercises } from "../data/exercises.js"

// Thursday 3 December 2026: this week is Mon 30. 11. – Sun 6. 12.
const TODAY = new Date(2026, 11, 3, 18, 30)

const workout = (date, ...exs) => ({ date, type: "push", exercises: exs })
const ex = (name, sets, reps = 8, weight = 50) => ({ name, sets, reps, weight })

describe("musclesFor", () => {
  test("every built-in exercise has an entry", () => {
    for (const name of Object.values(exercises).flat()) {
      expect(musclesFor(name), name).not.toBeNull()
    }
  })

  test("built-in names in any letters", () => {
    expect(musclesFor("BENCH PRESS (BARBELL)")).toEqual({ primary: ["chest"], secondary: ["triceps", "shoulders"] })
    expect(musclesFor("  lat pulldown ")).toEqual({ primary: ["back"], secondary: ["biceps"] })
    // The list's own entry wins over the name rules, which would say shoulders only.
    expect(musclesFor("Face Pull")).toEqual({ primary: ["shoulders"], secondary: ["back"] })
  })

  test("custom names by the movement in them, specific movements first", () => {
    const primary = (name) => musclesFor(name)?.primary
    expect(primary("Seated Leg Curl")).toEqual(["hamstrings"])
    expect(primary("EZ Bar Curl")).toEqual(["biceps"])
    expect(primary("Upright Row (Cable)")).toEqual(["shoulders"])
    expect(primary("Chest Supported Row")).toEqual(["back"])
    expect(primary("Stiff Leg Deadlift")).toEqual(["hamstrings", "glutes"])
    expect(primary("Sumo Deadlift")).toEqual(["glutes", "hamstrings"])
    expect(primary("Hip Thrust (Barbell)")).toEqual(["glutes"])
    expect(primary("Hack Squat")).toEqual(["quads", "glutes"])
    expect(primary("Close Grip Bench Press")).toEqual(["chest"])
    expect(primary("Tricep Dips")).toEqual(["triceps"])
    expect(primary("Skull Crusher")).toEqual(["triceps"])
    expect(primary("Incline Dumbbell Fly")).toEqual(["chest"])
    expect(primary("Reverse Fly")).toEqual(["shoulders"])
    expect(primary("Arnold Press")).toEqual(["shoulders"])
    expect(primary("Single Arm Lat Pulldown")).toEqual(["back"])
    expect(primary("Chin-up")).toEqual(["back"])
    expect(primary("Donkey Calf Raise")).toEqual(["calves"])
    expect(primary("Decline Crunch")).toEqual(["abs"])
  })

  test("lateral raises are shoulders, not lats", () => {
    expect(musclesFor("Cable Lateral Raise").primary).toEqual(["shoulders"])
  })

  test("conditioning counts for nothing; unknown names and blanks are null", () => {
    expect(musclesFor("Burpee")).toEqual({ primary: [], secondary: [] })
    expect(musclesFor("Rowing Machine")).toEqual({ primary: [], secondary: [] })
    expect(musclesFor("Cable Woodchop")).toBeNull()
    expect(musclesFor("Plate Pinch")).toBeNull() // "lat" only as a word
    expect(musclesFor("")).toBeNull()
    expect(musclesFor(null)).toBeNull()
  })
})

describe("weeklyMuscleSets", () => {
  test("primary muscles get every set, secondary ones half", () => {
    const { thisWeek } = weeklyMuscleSets([workout("2026-12-01", ex("Bent Over Row (Barbell)", 4))], TODAY)
    expect(thisWeek.totals.back).toBe(4)
    expect(thisWeek.totals.biceps).toBe(2)
    expect(thisWeek.totals.chest).toBe(0)
  })

  test("sums across workouts and exercises in the week, Monday to Sunday", () => {
    const { thisWeek, lastWeek } = weeklyMuscleSets(
      [
        workout("2026-11-30", ex("Bench Press (Barbell)", 4), ex("Pec Deck Fly", 3)), // Monday
        workout("2026-12-06", ex("Push-up", 3)), // Sunday
        workout("2026-11-29", ex("Bench Press (Barbell)", 5)), // Sunday before: last week
        workout("2026-11-23", ex("Bench Press (Barbell)", 2)), // Monday before: last week
        workout("2026-11-22", ex("Bench Press (Barbell)", 9)), // two weeks ago: neither
        workout("2026-12-07", ex("Bench Press (Barbell)", 9)), // next week: neither
      ],
      TODAY
    )
    expect(thisWeek.from).toBe("2026-11-30")
    expect(thisWeek.to).toBe("2026-12-06")
    expect(lastWeek.from).toBe("2026-11-23")
    expect(lastWeek.to).toBe("2026-11-29")
    expect(thisWeek.totals.chest).toBe(10)
    expect(thisWeek.totals.triceps).toBe(3.5)
    expect(lastWeek.totals.chest).toBe(7)
  })

  test("every muscle is in the totals, zero when untrained", () => {
    const { thisWeek } = weeklyMuscleSets([], TODAY)
    expect(Object.keys(thisWeek.totals)).toEqual(MUSCLES.map((m) => m.id))
    expect(Object.values(thisWeek.totals).every((n) => n === 0)).toBe(true)
  })

  test("bodyweight sets count; zero, negative, missing and fractional set counts don't add extra", () => {
    const { thisWeek } = weeklyMuscleSets(
      [
        workout(
          "2026-12-02",
          ex("Pull-up", 3, 8, 0),
          ex("Lat Pulldown", 0),
          ex("Lat Pulldown", -2),
          ex("Lat Pulldown", "abc"),
          ex("Lat Pulldown", 2.7)
        ),
      ],
      TODAY
    )
    expect(thisWeek.totals.back).toBe(5)
  })

  test("names it can't place are listed with this week's sets, merged in any letters, biggest first", () => {
    const { thisWeek, unknown } = weeklyMuscleSets(
      [
        workout("2026-12-01", ex("Cable Woodchop", 3), ex("Sled Push", 2)),
        workout("2026-12-03", ex("cable woodchop", 2), ex("  ", 4)),
        workout("2026-11-24", ex("Turkish Get-up", 3)), // last week: not listed
      ],
      TODAY
    )
    expect(unknown).toEqual([
      { name: "Cable Woodchop", sets: 5 },
      { name: "Sled Push", sets: 2 },
    ])
    expect(Object.values(thisWeek.totals).every((n) => n === 0)).toBe(true)
  })

  test("skips workouts without a valid date and tolerates missing exercises", () => {
    const { thisWeek } = weeklyMuscleSets(
      [{ date: "nope", exercises: [ex("Leg Press", 4)] }, { date: "2026-12-01" }, null],
      TODAY
    )
    expect(thisWeek.totals.quads).toBe(0)
  })

  test("on a Monday the week starts that day", () => {
    const { thisWeek } = weeklyMuscleSets([workout("2026-11-29", ex("Leg Press", 4))], new Date(2026, 10, 30))
    expect(thisWeek.from).toBe("2026-11-30")
    expect(thisWeek.totals.quads).toBe(0)
  })
})

describe("muscles assigned by hand", () => {
  const assigned = { "sled push": "quads", "turkish get-up": "none", "bench press (barbell)": "triceps" }

  test("an assigned name counts for that one muscle, whatever its case and spaces", () => {
    expect(musclesFor("  Sled PUSH ", assigned)).toEqual({ primary: ["quads"], secondary: [] })
  })

  test("'none' counts for nothing and is not unknown", () => {
    expect(musclesFor("Turkish Get-up", assigned)).toEqual({ primary: [], secondary: [] })
    const { thisWeek, unknown } = weeklyMuscleSets([workout("2026-12-01", ex("Turkish Get-up", 5))], TODAY, assigned)
    expect(unknown).toEqual([])
    expect(Object.values(thisWeek.totals).every((n) => n === 0)).toBe(true)
  })

  test("the owner's choice beats the built-in map", () => {
    expect(musclesFor("Bench Press (Barbell)", assigned)).toEqual({ primary: ["triceps"], secondary: [] })
  })

  test("an unknown value in the map is ignored", () => {
    expect(musclesFor("Sled Push", { "sled push": "legs" })).toBeNull()
  })

  test("weekly sums use the assignment", () => {
    const { thisWeek, lastWeek, unknown } = weeklyMuscleSets(
      [workout("2026-12-01", ex("Sled Push", 4), ex("Cable Woodchop", 3)), workout("2026-11-24", ex("Sled Push", 2))],
      TODAY,
      assigned,
    )
    expect(thisWeek.totals.quads).toBe(4)
    expect(lastWeek.totals.quads).toBe(2)
    expect(unknown).toEqual([{ name: "Cable Woodchop", sets: 3 }])
  })

  test("assignedIn lists the assignments this and last week's log uses, once each, in log order", () => {
    const list = assignedIn(
      [
        workout("2026-12-01", ex("Sled Push", 4), ex("sled push", 1)),
        workout("2026-11-24", ex("Turkish Get-up", 2)),
        workout("2026-11-01", ex("Bench Press (Barbell)", 2)),
      ],
      TODAY,
      assigned,
    )
    expect(list).toEqual([
      { name: "Sled Push", muscle: "quads" },
      { name: "Turkish Get-up", muscle: "none" },
    ])
  })
})

describe("targetZone", () => {
  test("below 10, 10 to 20 inclusive, above 20", () => {
    expect(targetZone(0)).toBe("below")
    expect(targetZone(9.5)).toBe("below")
    expect(targetZone(10)).toBe("within")
    expect(targetZone(20)).toBe("within")
    expect(targetZone(20.5)).toBe("above")
  })
})

describe("firstWeek", () => {
  test("the Monday of the oldest workout with a logged set", () => {
    const log = [
      workout("2026-11-20", ex("Leg Press", 3)), // Friday: week of Mon 16. 11.
      workout("2026-12-01", ex("Bench Press (Barbell)", 4)),
      workout("2026-10-07", ex("Leg Press", 0)), // no sets: doesn't count
      workout("2026-13-40", ex("Leg Press", 3)), // not a date
      { date: "2026-09-01" }, // no exercises
    ]
    expect(firstWeek(log)).toBe("2026-11-16")
  })

  test("a Sunday belongs to the week that started six days before", () => {
    expect(firstWeek([workout("2026-11-01", ex("Squat (Barbell)", 2))])).toBe("2026-10-26")
  })

  test("nothing logged: null", () => {
    expect(firstWeek([])).toBeNull()
    expect(firstWeek(undefined)).toBeNull()
    expect(firstWeek([workout("2026-11-20", ex("Leg Press", "x"))])).toBeNull()
  })
})

test("muscleTrends: every muscle over the same weeks, each like its own trend", () => {
  const log = [
    workout("2026-11-11", ex("Leg Press", 3)),
    workout("2026-11-25", ex("Bench Press (Barbell)", 4), ex("Sled Push", 2)),
    workout("2026-12-01", ex("Bent Over Row (Barbell)", 5)),
  ]
  const options = { today: TODAY, assigned: { "sled push": "quads" } }
  const { weeks, sets } = muscleTrends(log, options)
  expect(weeks).toHaveLength(8)
  expect(Object.keys(sets)).toEqual(MUSCLES.map((m) => m.id))
  expect(sets.quads).toEqual([null, null, null, null, 3, 0, 2, 0])
  expect(sets.back).toEqual([null, null, null, null, 0, 0, 0, 5])
  expect(sets.biceps[7]).toBe(2.5)
  for (const { id } of MUSCLES) expect(sets[id]).toEqual(muscleTrend(log, id, options).map((w) => w.sets))
})

describe("muscleTrend", () => {
  // Eight weeks ending with the week of TODAY: Mon 12. 10. ... Mon 30. 11.
  const MONDAYS = ["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]
  const sets = (trend) => trend.map((w) => w.sets)

  test("eight Monday-to-Sunday weeks, oldest first", () => {
    const trend = muscleTrend([workout("2026-10-12", ex("Leg Press", 1))], "quads", { today: TODAY })
    expect(trend.map((w) => w.from)).toEqual(MONDAYS)
    expect(trend[0].to).toBe("2026-10-18")
    expect(trend[7].to).toBe("2026-12-06")
  })

  test("primary sets count 1, secondary ½, summed per week; a Sunday belongs to its Monday's week", () => {
    const log = [
      workout("2026-11-30", ex("Bench Press (Barbell)", 4), ex("Pec Deck Fly", 3)),
      workout("2026-12-06", ex("Dips (Chest)", 3)), // Sunday: still this week
      workout("2026-11-29", ex("Bench Press (Barbell)", 5)), // Sunday: last week
      workout("2026-10-12", ex("Leg Press", 2)),
    ]
    expect(sets(muscleTrend(log, "chest", { today: TODAY }))).toEqual([0, 0, 0, 0, 0, 0, 5, 10])
    expect(sets(muscleTrend(log, "triceps", { today: TODAY }))).toEqual([0, 0, 0, 0, 0, 0, 2.5, 3.5])
  })

  test("weeks before the first logged set are null, later weeks without the muscle are 0", () => {
    const log = [workout("2026-11-11", ex("Leg Press", 3)), workout("2026-11-25", ex("Barbell Curl", 4))]
    expect(sets(muscleTrend(log, "quads", { today: TODAY }))).toEqual([null, null, null, null, 3, 0, 0, 0])
    expect(sets(muscleTrend(log, "biceps", { today: TODAY }))).toEqual([null, null, null, null, 0, 0, 4, 0])
  })

  test("an empty log: every week null", () => {
    expect(sets(muscleTrend([], "chest", { today: TODAY }))).toEqual(Array(8).fill(null))
    expect(sets(muscleTrend(undefined, "chest", { today: TODAY }))).toEqual(Array(8).fill(null))
  })

  test("an older log than the window: all eight weeks count from 0", () => {
    const log = [workout("2026-01-05", ex("Leg Press", 3)), workout("2026-12-01", ex("Leg Press", 2))]
    expect(sets(muscleTrend(log, "quads", { today: TODAY }))).toEqual([0, 0, 0, 0, 0, 0, 0, 2])
  })

  test("hand assignments count like in the rows; 'none' and unknown names count for nothing", () => {
    const assigned = { "sled push": "quads", "yoke walk": "none" }
    const log = [workout("2026-12-01", ex("Sled Push", 4), ex("Yoke Walk", 3), ex("Cable Woodchop", 2), ex("Leg Press", 1))]
    expect(muscleTrend(log, "quads", { today: TODAY, assigned })[7].sets).toBe(5)
    expect(muscleTrend(log, "quads", { today: TODAY })[7].sets).toBe(1)
  })

  test("after the window, invalid dates and set counts are ignored", () => {
    const log = [
      workout("2026-12-07", ex("Leg Press", 9)), // next week
      workout("2026-10-11", ex("Leg Press", 9)), // Sunday before the window
      workout("2026-13-01", ex("Leg Press", 9)),
      workout("2026-12-01", ex("Leg Press", 0), ex("Leg Press", "x"), ex("Leg Press", 2.7)),
    ]
    expect(sets(muscleTrend(log, "quads", { today: TODAY }))).toEqual([0, 0, 0, 0, 0, 0, 0, 2])
  })

  test("the same numbers as weeklyMuscleSets for this and last week, for every muscle", () => {
    const assigned = { "sled push": "glutes" }
    const log = [
      workout("2026-12-01", ex("Deadlift (Conventional)", 3), ex("Pull-up", 4), ex("Sled Push", 2)),
      workout("2026-12-03", ex("Face Pull", 3), ex("Romanian Deadlift", 3)),
      workout("2026-11-26", ex("Squat (Barbell Back)", 5), ex("Incline Bench Press (Dumbbell)", 3)),
      workout("2026-11-20", ex("Leg Press", 4)),
    ]
    const { thisWeek, lastWeek } = weeklyMuscleSets(log, TODAY, assigned)
    for (const { id } of MUSCLES) {
      const trend = muscleTrend(log, id, { today: TODAY, assigned })
      expect([id, trend[6].sets, trend[7].sets]).toEqual([id, lastWeek.totals[id], thisWeek.totals[id]])
    }
  })

  test("a custom number of weeks", () => {
    const trend = muscleTrend([workout("2026-11-25", ex("Leg Press", 2))], "quads", { weeks: 3, today: TODAY })
    expect(trend.map((w) => [w.from, w.sets])).toEqual([
      ["2026-11-16", null],
      ["2026-11-23", 2],
      ["2026-11-30", 0],
    ])
  })
})
