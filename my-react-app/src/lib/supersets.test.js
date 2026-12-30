import { describe, expect, test } from "vitest"
import { areTogether, joinNext, roundGoesOn, splitAfter, supersetLabels, supersetsOf, turnIn } from "./supersets.js"
import { changeSet, groupExercises, moveExercise } from "./setLog.js"
import { templateFromWorkout } from "./templates.js"
import { sanitizeDraft } from "./workoutDraft.js"
import { workoutsToCsv } from "./csvExport.js"
import { csvToWorkouts, workoutSignature } from "./csvImport.js"

const entry = (name, superset, more) => ({ id: name, name, sets: 3, reps: 8, weight: 40, ...(superset && { superset }), ...more })
const labels = (list) => supersetLabels(groupExercises(list))
const join = (list, at) => joinNext(groupExercises(list), at)
const split = (list, at) => splitAfter(groupExercises(list), at)

describe("what is a superset", () => {
  test("neighbours with the same mark, numbered as in a gym", () => {
    expect(labels([entry("A", "1"), entry("B", "1"), entry("C"), entry("D", "2"), entry("E", "2"), entry("F", "3"), entry("G", "3")])).toEqual(["A1", "A2", null, "B1", "B2", "C1", "C2"])
  })
  test("a mark that is alone means nothing", () => {
    expect(labels([entry("A", "1"), entry("B"), entry("C", "1")])).toEqual([null, null, null])
  })
  test("several entries of one exercise are one member", () => {
    expect(labels([entry("A", "1"), entry("A", "1", { id: 2, reps: 7 }), entry("B", "1")])).toEqual(["A1", "A2"])
    expect(labels([entry("A", "1"), entry("A", "1", { id: 2, reps: 7 })])).toEqual([null])
  })
  test("damaged marks", () => {
    expect(labels([entry("A", " "), entry("B", " ")])).toEqual([null, null])
    expect(supersetsOf(groupExercises([null, entry("B", {})]))).toEqual([null, null])
    expect(labels([entry("A", 7), entry("B", "7")])).toEqual(["A1", "A2"])
  })
})

describe("joining and splitting", () => {
  test("two, then a third", () => {
    const two = join([entry("A"), entry("B"), entry("C")], 0)
    expect(labels(two)).toEqual(["A1", "A2", null])
    expect(labels(join(two, 1))).toEqual(["A1", "A2", "A3"])
  })
  test("a split leaves no marks on exercises of their own", () => {
    const list = [entry("A"), entry("B"), entry("C")]
    expect(split(join(list, 0), 0)).toEqual(list)
  })
  test("four split in the middle are two supersets", () => {
    const four = [0, 1, 2].reduce(join, [entry("A"), entry("B"), entry("C"), entry("D")])
    expect(labels(split(four, 1))).toEqual(["A1", "A2", "B1", "B2"])
  })
  test("one moved in between and away again changes nothing", () => {
    const list = join([entry("A"), entry("B"), entry("C")], 0)
    const between = moveExercise(list, 2, -1)
    expect(labels(between)).toEqual([null, null, null])
    expect(moveExercise(between, 1, 1)).toEqual(list)
  })
  test("the last one has no next", () => {
    const list = [entry("A"), entry("B")]
    expect(join(list, 1)).toEqual(list)
  })

  test("random actions: joining joins exactly those, splitting separates them, and no numbers are lost", () => {
    let seed = 7
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n
    const pairs = (list) => supersetsOf(groupExercises(list)).slice(0, -1).map((run, i) => Boolean(run?.includes(i + 1)))
    const plain = (list) => list.map(({ name, reps }) => name + reps).sort()
    for (let round = 0; round < 300; round++) {
      let list = Array.from({ length: 2 + random(6) }, (_, i) => entry(`${i}`))
      const before = plain(list)
      for (let step = 0; step < 12; step++) {
        const at = random(list.length - 1)
        const linked = pairs(list)
        const action = random(3)
        if (action === 0) {
          list = join(list, at)
          linked[at] = true
          expect(pairs(list)).toEqual(linked)
        } else if (action === 1) {
          list = split(list, at)
          linked[at] = false
          expect(pairs(list)).toEqual(linked)
        } else list = moveExercise(list, at, random(2) ? 1 : -1)
        expect(plain(list)).toEqual(before)
      }
    }
  })
})

test("were they together", () => {
  const groups = groupExercises([entry("Fly", "1"), entry("Row", "1"), entry("Curl")])
  expect(areTogether(groups, "row", " Fly ")).toBe(true)
  expect(areTogether(groups, "Row", "Curl")).toBe(false)
  expect(areTogether(groups, "Row", "Row")).toBe(false)
  expect(areTogether([], undefined, undefined)).toBe(false)
})

describe("the round", () => {
  const counts = (...pairs) => pairs.map(([done, total]) => ({ done, total }))
  test("goes on until all have done as many, or have none left", () => {
    expect(roundGoesOn([0, 1], counts([1, 3], [0, 3]), 0)).toBe(true)
    expect(roundGoesOn([0, 1], counts([1, 3], [1, 3]), 1)).toBe(false)
    expect(roundGoesOn([0, 1], counts([3, 3], [2, 2]), 0)).toBe(false)
    expect(roundGoesOn([0, 1, 2], counts([2, 3], [2, 3], [1, 3]), 1)).toBe(true)
  })
  test("whose turn it is", () => {
    expect(turnIn([0, 1], counts([1, 3], [0, 3]))).toBe(1)
    expect(turnIn([0, 1], counts([1, 3], [1, 3]))).toBe(0)
    expect(turnIn([0, 1], counts([2, 3], [2, 2]))).toBe(0)
    expect(turnIn([0, 1], counts([3, 3], [2, 2]))).toBe(null)
  })
})

describe("the mark survives", () => {
  const list = join([entry("A"), entry("B"), entry("C")], 0)

  test("a changed set", () => {
    const changed = changeSet(list, 0, 2, { reps: 6 }, () => "new")
    expect(changed.slice(0, 2).map((ex) => ex.superset)).toEqual(["1", "1"])
    expect(labels(changed)).toEqual(["A1", "A2", null])
  })
  test("a reload in the middle of a workout", () => {
    expect(labels(sanitizeDraft({ type: "push", exercises: list }).exercises)).toEqual(["A1", "A2", null])
  })
  test("a template, also one with sets that differ", () => {
    const workout = { type: "push", exercises: changeSet(list, 0, 2, { reps: 6 }, () => "new") }
    const { exercises } = templateFromWorkout(workout, "T")
    expect(labels(exercises)).toEqual(["A1", "A2", null])
    expect(exercises[2]).not.toHaveProperty("superset")
  })
  test("a template doesn't get a mark that was alone", () => {
    const { exercises } = templateFromWorkout({ type: "push", exercises: [entry("A", "1"), entry("B")] }, "T")
    expect(exercises.some((ex) => "superset" in ex)).toBe(false)
  })
  test.each(["cs", "en"])("CSV in %s, and it is still the same workout", (language) => {
    const workout = { date: "2026-12-30", type: "push", note: "", exercises: list }
    const { workouts, errors } = csvToWorkouts(workoutsToCsv([workout], { language }))
    expect(errors).toEqual([])
    expect(labels(workouts[0].exercises)).toEqual(["A1", "A2", null])
    expect(workoutSignature(workouts[0])).toBe(workoutSignature({ ...workout, exercises: list.map((ex) => ({ ...ex, superset: undefined })) }))
  })
})
