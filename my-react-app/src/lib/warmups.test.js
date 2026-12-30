import { describe, test, expect } from "vitest"
import { isWarmup, setsIn, workingEntries } from "./warmups.js"
import { addSet, addWarmups, changeSet, formatSets, formatWarmups, hasLaterSets, repeatSet, setCount, setsOf, setTitle, workingSets } from "./setLog.js"
import { proposeWarmups } from "./warmupPlan.js"
import { DEFAULT_PLATES } from "./plates.js"
import { fromDisplayWeight, toDisplayWeight } from "./preferences.js"
import { oneRepMaxHistory, personalRecords, summarize, workoutVolume } from "./stats.js"
import { beats, bestLifts, standingRecords } from "./records.js"
import { assignedIn, firstWeek, muscleTrends, weeklyMuscleSets } from "./muscles.js"
import { lastPerformance } from "./history.js"
import { suggestProgression } from "./progression.js"
import { normalizeTemplate, templateFromWorkout } from "./templates.js"
import { sanitizeDraft } from "./workoutDraft.js"
import { addPending, loadPending } from "./pendingWorkouts.js"
import { loadWorkoutsCopy, saveWorkoutsCopy } from "./deviceCopy.js"
import { sameVersion } from "./pendingChanges.js"
import { workoutsToCsv } from "./csvExport.js"
import { csvToWorkouts, planImport } from "./csvImport.js"
import { renameExercises } from "./exerciseNames.js"
import { todaysWorkout } from "./todaysWorkout.js"
import { weeklyAdherence } from "./adherence.js"

const e = (id, name, sets, reps, weight) => ({ id, name, sets, reps, weight })
const w = (id, name, warmupSets, reps, weight) => ({ id, name, sets: 0, warmupSets, reps, weight })
let next = 100
const newId = () => next++
const flat = (text) => text.replaceAll("\u00a0", " ")

// The warm-ups are heavier than the work on purpose: whatever counts one shows it.
const BENCH = "Bench Press (Barbell)"
const day = "2026-12-22"
const workout = {
  id: "a",
  date: day,
  type: "push",
  note: "",
  exercises: [w(1, BENCH, 2, 10, 200), w(2, BENCH, 1, 5, 220), e(3, BENCH, 3, 8, 80), w(4, "Dips", 5, 10, 90)],
}

describe("what a warm-up is", () => {
  test("an entry with no sets and a number of warm-up sets", () => {
    expect([w(1, "B", 2, 5, 40), e(1, "B", 3, 5, 40), { ...e(1, "B", 3, 5, 40), warmupSets: 2 }, {}, null].map(isWarmup)).toEqual([true, false, false, false, false])
    expect(setsIn(w(1, "B", 2, 5, 40))).toBe(2)
    expect(workingEntries(workout.exercises).map((ex) => ex.id)).toEqual([3])
  })
})

describe("sets of an exercise with warm-ups", () => {
  const list = [w(1, "B", 2, 5, 40), e(2, "B", 3, 5, 80)]

  test("are read one by one and numbered on their own", () => {
    const sets = setsOf(list)
    expect(setCount(list)).toBe(5)
    expect(sets.map((_, i) => setTitle(sets, i))).toEqual(["Rozcvička 1", "Rozcvička 2", "Série 1", "Série 2", "Série 3"])
    expect(sets.map((_, i) => hasLaterSets(sets, i))).toEqual([true, false, true, true, false])
  })

  test("a set becomes a warm-up and back, and equal ones of the other kind aren't joined", () => {
    const one = changeSet([e(2, "B", 3, 5, 80)], 0, 0, { warmup: true }, newId)
    expect(one).toEqual([w(2, "B", 1, 5, 80), { ...e(0, "B", 2, 5, 80), id: expect.any(Number) }])
    expect(changeSet(one, 0, 0, { warmup: false }, newId)).toEqual([e(2, "B", 3, 5, 80)])
    expect(changeSet(list, 0, 1, { reps: 3 }, newId).map((x) => [x.sets, x.warmupSets, x.reps])).toEqual([[0, 1, 5], [0, 1, 3], [3, undefined, 5]])
  })

  test("the same for the sets after it stays within its kind", () => {
    const varied = [w(1, "B", 1, 10, 20), w(2, "B", 1, 5, 40), e(3, "B", 1, 5, 80), e(4, "B", 2, 4, 75)]
    expect(repeatSet(varied, 0, 0, newId).map((x) => [x.sets, x.warmupSets, x.weight])).toEqual([[0, 2, 20], [1, undefined, 80], [2, undefined, 75]])
    expect(repeatSet(varied, 0, 2, newId).map((x) => [x.sets, x.warmupSets, x.weight])).toEqual([[0, 1, 20], [0, 1, 40], [3, undefined, 80]])
  })

  test("another set is a working one after working ones", () => {
    expect(addSet(list, 0, newId).at(-1)).toEqual(e(2, "B", 4, 5, 80))
  })

  test("proposed ones go before the first working set, and the exercise keeps its first id", () => {
    const after = addWarmups([e(1, "Row", 3, 8, 60), e(2, "B", 3, 5, 80)], 1, [{ reps: 10, weight: 20 }, { reps: 5, weight: 40 }], newId)
    expect(after.map((x) => [x.name, x.sets, x.warmupSets, x.weight])).toEqual([["Row", 3, undefined, 60], ["B", 0, 1, 20], ["B", 0, 1, 40], ["B", 3, undefined, 80]])
    expect(after[1].id).toBe(2)
    const only = [w(1, "B", 1, 5, 40)]
    expect(addWarmups(only, 0, [{ reps: 5, weight: 20 }], newId)).toBe(only)
  })

  test("are written apart from the working sets", () => {
    expect(formatSets(list, "metric")).toBe("3×5 · 80 kg")
    expect(flat(formatWarmups([w(1, "B", 1, 10, 20), ...list], "metric"))).toBe("1×10 · 20 kg + 2×5 · 40 kg")
    expect(formatWarmups([list[1]], "metric")).toBe("")
    expect(formatSets([list[0]], "metric")).toBe("")
  })
})

describe("statistics leave warm-ups out", () => {
  test("volume", () => {
    expect(workoutVolume(workout)).toBe(3 * 8 * 80)
    expect(summarize([workout], new Date(2026, 11, 22)).volumeLast7Days).toBe(1920)
  })

  test("records and the 1RM chart", () => {
    expect(personalRecords([workout])).toMatchObject([{ name: BENCH, bestWeight: 80 }])
    expect(oneRepMaxHistory([workout], BENCH)).toEqual([{ date: day, e1rm: 101.3 }])
    expect(bestLifts([workout], BENCH)).toMatchObject({ weight: 80 })
    expect(bestLifts([workout], "Dips")).toBeNull()
    expect(beats(w(1, BENCH, 1, 1, 300), { weight: 80, e1rm: 100, e1rmWeight: 80 })).toBeNull()
    const later = { id: "b", date: "2026-12-23", exercises: [w(1, BENCH, 1, 1, 300), e(2, BENCH, 1, 8, 82.5)] }
    expect([...standingRecords([workout, later]).get("b")]).toEqual([[1, "weight"]])
  })

  test("sets per muscle, the trend, the first week and assigned names", () => {
    const today = new Date(2026, 11, 22)
    expect(weeklyMuscleSets([workout], today).thisWeek.totals).toMatchObject({ chest: 3, triceps: 1.5 })
    const own = { date: day, exercises: [w(1, "Sled Push", 3, 10, 50)] }
    expect(weeklyMuscleSets([own], today).unknown).toEqual([])
    expect(assignedIn([own], today, { "sled push": "quads" })).toEqual([])
    expect(firstWeek([own])).toBeNull()
    expect(muscleTrends([workout], { today, weeks: 1 }).sets.chest).toEqual([3])
  })

  test("last time, the working sets and the suggestion", () => {
    const onlyWarm = { date: "2026-12-26", exercises: [w(1, BENCH, 2, 10, 40)] }
    const last = lastPerformance([onlyWarm, workout], BENCH)
    expect(last).toEqual({ date: day, entries: [{ sets: 3, reps: 8, weight: 80 }] })
    expect(workingSets(workout.exercises.slice(0, 3))).toEqual({ sets: 3, reps: 8, weight: 80 })
    expect(workingSets([w(1, "B", 2, 5, 40)])).toBeNull()
    expect(suggestProgression(workingSets(last.entries))).toMatchObject({ sets: 3, reps: 9, weight: 80 })
  })

  test("a template has the working sets only", () => {
    expect(templateFromWorkout(workout, "Push A").exercises).toEqual([{ name: BENCH, sets: 3, reps: 8, weight: 80 }])
    expect(templateFromWorkout({ ...workout, exercises: [w(1, "Dips", 1, 5, 0)] }, "X")).toBeNull()
    expect(normalizeTemplate(null)).toBeNull()
  })

  test("the workout itself counts, whatever is in it", () => {
    const plan = [{ type: "off" }, { type: "push" }, ...Array(5).fill({ type: "off" })]
    const warm = { ...workout, exercises: [w(1, "Dips", 1, 5, 0)] }
    expect(weeklyAdherence(plan, [warm], { weeks: 1, today: new Date(2026, 11, 22) })[0].completed).toBe(1)
    expect(todaysWorkout(plan, [warm], new Date(2026, 11, 29)).exerciseNames).toEqual(["Dips"])
  })
})

describe("warm-ups are kept", () => {
  test("by the draft, with the ticked-off sets, and by the offline queue", () => {
    const draft = sanitizeDraft({ ...workout, id: undefined, done: { 1: 4 } })
    expect(draft.exercises).toEqual(workout.exercises)
    expect(draft.done).toEqual({ 1: 4 })
    addPending(localStorage, "u", workout)
    expect(loadPending(localStorage, "u")[0].exercises).toEqual(workout.exercises)
  })

  test("but not damaged ones", () => {
    const list = [{ ...w(1, "B", 101, 5, 40) }, { ...w(2, "B", "x", 5, 40) }, e(3, "B", 0, 5, 40), w(4, "B", 1, 5, 40)]
    expect(sanitizeDraft({ exercises: list }).exercises.map((x) => x.id)).toEqual([4])
  })

  test("by the device's copy, and they make another version of a workout", () => {
    saveWorkoutsCopy(localStorage, "u", { workouts: [workout], at: "2026-12-22T10:00:00Z" })
    expect(loadWorkoutsCopy(localStorage, "u").workouts[0].exercises).toEqual(workout.exercises)
    expect(sameVersion(workout, { ...workout, exercises: workout.exercises.slice(1) })).toBe(false)
  })

  test("when an import renames two exercises to one", () => {
    const renamed = renameExercises([{ exercises: [w(1, "X", 1, 5, 40), w(2, "Y", 2, 5, 40), e(3, "Y", 1, 5, 40)] }], { X: "B", Y: "B" })
    expect(renamed[0].exercises.map((x) => [x.name, x.sets, x.warmupSets])).toEqual([["B", 0, 3], ["B", 1, undefined]])
  })
})

describe("CSV", () => {
  const withoutIds = workout.exercises.map((ex) => ({ ...ex, id: undefined }))

  test("goes out and comes back", () => {
    const csv = workoutsToCsv([workout])
    expect(csv).toContain(`${day};push;${BENCH};0;10;200;;2;;;\r\n`)
    const { workouts, errors } = csvToWorkouts(csv)
    expect(errors).toEqual([])
    expect(workouts[0].exercises.map((ex) => ({ ...ex, id: undefined }))).toEqual(withoutIds)
  })

  test("a file from before warm-ups, and one a spreadsheet emptied the zeros of", () => {
    const old = `date,workout_type,exercise,sets,reps,weight_kg,note\n${day},push,Bench,3,8,80,\n`
    expect(csvToWorkouts(old).workouts[0].exercises).toEqual([{ name: "Bench", sets: 3, reps: 8, weight: 80 }])
    const edited = `date;workout_type;exercise;sets;reps;weight_kg;note;warmup_sets\n${day};push;Bench;;8;40;;2\n${day};push;Bench;3;8;80;;0\n`
    expect(csvToWorkouts(edited).workouts[0].exercises).toEqual([
      { name: "Bench", sets: 0, warmupSets: 2, reps: 8, weight: 40 },
      { name: "Bench", sets: 3, reps: 8, weight: 80 },
    ])
  })

  test("wrong numbers are named by line", () => {
    const row = (sets, warm) => csvToWorkouts(`date,workout_type,exercise,sets,reps,weight_kg,note,warmup_sets\n${day},push,Bench,${sets},8,80,,${warm}\n`).errors
    expect(row(3, 2)).toEqual([{ line: 2, message: "řádek má série i rozcvičovací série, rozděl ho na dva." }])
    expect(row(0, -1)[0].message).toContain("rozcvičovací série musí být celé číslo od 0")
    expect(row(0, "x")[0].message).toContain("je „x“")
    expect(row(0, "")[0].message).toContain("série musí být celé číslo od 1")
    expect(row("x", 2)[0].message).toContain("série musí být celé číslo od 1")
  })

  test("a workout imported before warm-ups existed isn't added again with them", () => {
    const before = { ...workout, exercises: [e(1, BENCH, 5, 8, 80)] }
    const now = { ...workout, exercises: [w(1, BENCH, 2, 10, 40), e(2, BENCH, 3, 8, 80), w(3, BENCH, 1, 3, 60), e(4, BENCH, 2, 8, 80)] }
    expect(planImport([now], [before])).toEqual({ fresh: [], duplicates: 1 })
    const warm = (reps) => ({ ...workout, exercises: [w(1, BENCH, 2, reps, 40)] })
    expect(planImport([warm(5), warm(5), warm(6)], [{ ...workout, exercises: [] }]).fresh).toHaveLength(2)
  })
})

describe("proposed warm-ups", () => {
  const plan = (weight, options) =>
    proposeWarmups(weight, { loading: "barbell", plates: DEFAULT_PLATES.metric, ...options }).map((set) => [set.reps, set.weight])

  test("the empty bar, half, 70 % and 85 %, rounded down to the plates", () => {
    expect(plan(100)).toEqual([[10, 20], [5, 50], [3, 70], [2, 85]])
    expect(plan(87.5)).toEqual([[10, 20], [5, 42.5], [3, 60], [2, 72.5]])
    expect(plan(100, { plates: [20, 10] })).toEqual([[10, 20], [5, 40], [3, 60], [2, 80]])
  })

  test("light weights get fewer, the empty bar and bodyweight none", () => {
    expect(plan(40)).toEqual([[10, 20], [3, 27.5], [2, 32.5]])
    expect(plan(22.5)).toEqual([[10, 20]])
    expect(plan(20)).toEqual([])
    expect(plan(0)).toEqual([])
    expect(plan(15)).toEqual([])
  })

  test("machines and a landmine have no empty bar, dumbbells and cables no proposal", () => {
    expect(plan(100, { loading: "machine" })).toEqual([[5, 50], [3, 70], [2, 85]])
    expect(plan(50, { loading: "landmine" })).toEqual([[5, 25], [3, 35], [2, 42.5]])
    expect(plan(100, { loading: "none" })).toEqual([])
  })

  test("in pounds, from the pounds on the bar", () => {
    const sets = proposeWarmups(fromDisplayWeight(225, "imperial"), { loading: "barbell", units: "imperial", plates: DEFAULT_PLATES.imperial })
    expect(sets.map((set) => toDisplayWeight(set.weight, "imperial"))).toEqual([45, 110, 155, 190])
  })

  test("always lighter than the work and heavier than the one before, for any weight", () => {
    for (let kg = 0; kg <= 400; kg += 1.25) {
      for (const loading of ["barbell", "machine", "landmine"]) {
        const weights = plan(kg, { loading }).map(([, weight]) => weight)
        expect([...weights, kg].every((x, i, all) => i === 0 || x > all[i - 1])).toBe(true)
      }
    }
  })
})
