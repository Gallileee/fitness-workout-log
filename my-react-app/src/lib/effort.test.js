import { describe, expect, test } from "vitest"
import { effortField, parseRpe, reserveLabel, reserveOf, reserveText, rpeOf } from "./effort"
import { addSet, changeSet, formatSets, repeatSet, workingSets } from "./setLog"
import { suggestProgression } from "./progression"
import { sanitizeDraft } from "./workoutDraft"
import { workoutsToCsv } from "./csvExport"
import { csvToWorkouts, planImport } from "./csvImport"
import { estimateOneRepMax } from "./stats"

const bench = (sets, reps, weight, rpe) => ({ id: `${sets}-${reps}-${rpe}`, name: "Bench", sets, reps, weight, ...(rpe && { rpe }) })
let next = 0
const newId = () => ++next
const withoutIds = (list) => list.map((ex) => ({ ...ex, id: undefined }))

describe("the field", () => {
  test("only halves from 1 to 10 are an effort", () => {
    for (const rpe of [1, 8, 8.5, 10]) expect(effortField(rpe)).toEqual({ rpe })
    for (const rpe of [0, 0.5, 11, 8.3, "8", null, undefined, NaN]) expect(effortField(rpe)).toEqual({})
    expect(["", "8", "8,5", "8.0", " 10 ", "x", "11", "0", "8.25"].map(parseRpe)).toEqual([undefined, 8, 8.5, 8, 10, null, null, null, null])
  })

  test("as repetitions in reserve", () => {
    for (const reserve of [0, 1, 2, 3, 4]) expect(reserveOf({ rpe: rpeOf(reserve) })).toBe(reserve)
    expect([10, 9, 8.5, 6, 3].map((rpe) => reserveLabel(reserveOf({ rpe })))).toEqual(["0", "1", "1–2", "4+", "4+"])
    expect(reserveOf({})).toBeNull()
    expect(reserveText([bench(3, 8, 80), bench(1, 8, 80, 8), bench(1, 6, 60)])).toBe("v rezervě 2")
    expect(reserveText([bench(3, 8, 80, 10)])).toBe("na doraz")
    expect(reserveText([bench(3, 8, 80)])).toBe("")
  })
})

describe("in the log", () => {
  test("splits off its own set, and the exercise still reads as one", () => {
    const list = changeSet([bench(3, 8, 80)], 0, 2, { rpe: 9 }, newId)
    expect(withoutIds(list)).toEqual(withoutIds([bench(2, 8, 80), bench(1, 8, 80, 9)]))
    expect(list[0].id).toBe("3-8-undefined") // the form keeps what is ticked off under it
    expect(formatSets(list, "metric").replaceAll("\u00a0", " ")).toBe("3×8 · 80 kg")
    expect(withoutIds(changeSet(list, 0, 2, { rpe: undefined }, newId))).toEqual(withoutIds([bench(3, 8, 80)]))
  })

  test("isn't copied to another set, and a warm-up has none", () => {
    const list = [bench(1, 8, 80, 9), bench(1, 6, 80)]
    expect(withoutIds(repeatSet(list, 0, 0, newId))).toEqual(withoutIds([bench(1, 8, 80, 9), bench(1, 8, 80)]))
    expect(withoutIds(addSet([bench(1, 8, 80, 9)], 0, newId))).toEqual(withoutIds([bench(1, 8, 80, 9), bench(1, 8, 80)]))
    expect(changeSet([bench(1, 8, 80, 9)], 0, 0, { warmup: true }, newId)[0]).not.toHaveProperty("rpe")
  })

  test("survives a reload of the unsaved form", () => {
    const { exercises } = sanitizeDraft({ date: "2026-12-30", type: "push", exercises: [bench(1, 8, 80, 8.5), { ...bench(1, 8, 80), id: "x", rpe: "bad" }] })
    expect(exercises.map((ex) => ex.rpe)).toEqual([8.5, undefined])
  })

  test("goes out to a file and comes back, and a file without it is the same workout", () => {
    const workout = { date: "2026-12-30", type: "push", note: "", exercises: [bench(2, 8, 80), bench(1, 8, 80, 8.5)] }
    const { workouts, errors } = csvToWorkouts(workoutsToCsv([workout]))
    expect(errors).toEqual([])
    expect(withoutIds(workouts[0].exercises)).toEqual(withoutIds(workout.exercises))
    expect(planImport([{ ...workout, exercises: [bench(3, 8, 80)] }], workouts)).toEqual({ fresh: [], duplicates: 1 })
    const bad = csvToWorkouts("date,workout_type,exercise,sets,reps,weight_kg,note,rpe\n2026-12-30,push,Bench,3,8,80,,12\n")
    expect(bad.errors).toEqual([{ line: 2, message: "rpe musí být číslo od 1 do 10 po polovinách (je „12“)." }])
  })
})

describe("the suggestion", () => {
  const suggest = (entries, options) => suggestProgression(workingSets(entries), options)

  test("counts the hardest of the working sets", () => {
    expect(workingSets([bench(1, 8, 80, 7), bench(1, 8, 80, 9), bench(1, 8, 60, 6)])).toEqual({ sets: 2, reps: 8, weight: 80, reserve: 1 })
    expect(workingSets([bench(3, 8, 80)])).not.toHaveProperty("reserve")
  })

  test("nothing left: the same again, unless the range is done", () => {
    expect(suggest([bench(3, 8, 80, 10)])).toEqual({ sets: 3, reps: 8, weight: 80, reason: "limit" })
    expect(suggest([bench(3, 10, 80, 10)])).toMatchObject({ reps: 6, weight: 82.5, reason: "weight" })
    expect(suggest([bench(3, 8, 0, 10)])).toMatchObject({ reps: 8, reason: "limit" })
  })

  test("plenty left: more weight without waiting for the top of the range", () => {
    expect(suggest([bench(3, 8, 80, 7)])).toEqual({ sets: 3, reps: 8, weight: 82.5, reason: "easy" })
    // On a light dumbbell the next step is too much for three spare repetitions.
    expect(suggest([bench(3, 8, 10, 7)])).toMatchObject({ reps: 9, weight: 10, reason: "reps" })
    expect(suggest([bench(3, 6, 80, 7)])).toMatchObject({ reps: 6, weight: 82.5, reason: "easy" }) // the bottom of the range is in it
    expect(suggest([bench(3, 10, 80, 7)])).toMatchObject({ reps: 6, weight: 82.5, reason: "weight" })
    expect(suggest([bench(3, 8, 0, 6)])).toMatchObject({ reps: 9, weight: 0, reason: "bodyweight" })
    // Fewer repetitions than the range has: more of them first.
    expect(suggest([bench(3, 4, 100, 6)])).toMatchObject({ reps: 5, weight: 100, reason: "reps" })
    // Some sets were lighter: all of them with this weight first.
    expect(suggest([bench(2, 8, 80, 7), bench(1, 8, 75)])).toMatchObject({ reps: 9, weight: 80, reason: "reps" })
  })

  test("one or two left, or nobody said: as before", () => {
    for (const rpe of [8, 9, undefined]) expect(suggest([bench(3, 8, 80, rpe)])).toMatchObject({ reps: 9, weight: 80, reason: "reps" })
  })

  test("never asks for a set the last one says can't be done, over all weights and repetitions", () => {
    for (let weight = 2.5; weight <= 200; weight += 2.5) {
      for (let reps = 1; reps <= 9; reps++) {
        for (const reserve of [3, 4]) {
          const next = suggest([bench(3, reps, weight, rpeOf(reserve))], { repRange: "1-10" })
          if (reps + reserve > 10 || next.reps > 10) continue // the estimate goes up to 10
          expect(estimateOneRepMax(next.weight, next.reps)).toBeLessThanOrEqual(estimateOneRepMax(weight, reps + reserve) + 0.1)
        }
      }
    }
  })
})
