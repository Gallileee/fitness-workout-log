import { describe, test, expect } from "vitest"
import { addSet, changeSet, formatSets, groupExercises, removeSet, repeatSet, setsOf, workingSets } from "./setLog.js"

const e = (id, name, sets, reps, weight) => ({ id, name, sets, reps, weight })
const plain = (list) => list.map(({ sets, reps, weight }) => [sets, reps, weight])
let next = 100
const newId = () => next++

describe("groupExercises", () => {
  test("entries of one exercise next to each other are one group, in any letters", () => {
    const list = [e(1, "Bench", 2, 8, 80), e(2, "bench ", 1, 7, 80), e(3, "Row", 3, 8, 60), e(4, "Bench", 1, 5, 90)]
    expect(groupExercises(list).map((g) => [g.name, g.start, g.entries.map((x) => x.id)])).toEqual([
      ["Bench", 0, [1, 2]],
      ["Row", 2, [3]],
      ["Bench", 3, [4]],
    ])
  })

  test("damaged lists", () => {
    expect(groupExercises(null)).toEqual([])
    expect(groupExercises([null, e(1, "", 1, 1, 1), e(2, "", 1, 1, 1)]).map((g) => g.entries.length)).toEqual([1, 1, 1])
  })
})

describe("changing sets", () => {
  const list = [e(1, "Row", 3, 8, 60), e(2, "Bench", 4, 8, 80), e(3, "Dips", 3, 10, 0)]

  test("one set done with fewer repetitions splits the entry and leaves the others alone", () => {
    const after = changeSet(list, 1, 2, { reps: 7 }, newId)
    expect(after[0]).toBe(list[0])
    expect(after.at(-1)).toBe(list[2])
    expect(plain(after.slice(1, -1))).toEqual([[2, 8, 80], [1, 7, 80], [1, 8, 80]])
    expect(after[1].id).toBe(2)
    expect(new Set(after.map((x) => x.id)).size).toBe(after.length)
  })

  test("changing it back joins them again, under the same id", () => {
    const split = changeSet(list, 1, 1, { weight: 75 }, newId)
    expect(changeSet(split, 1, 1, { weight: 80 }, newId)).toEqual(list)
  })

  test("the first set changed: the exercise keeps its id", () => {
    expect(changeSet(list, 1, 0, { reps: 9 }, newId)[1]).toMatchObject({ id: 2, sets: 1, reps: 9 })
  })

  test("the same for the sets after it", () => {
    const after = repeatSet(changeSet(list, 1, 1, { weight: 75, reps: 6 }, newId), 1, 1, newId)
    expect(plain(after.slice(1, -1))).toEqual([[1, 8, 80], [3, 6, 75]])
  })

  test("adding a set like the last one, and taking one away", () => {
    const more = addSet(list, 1, newId)
    expect(plain(more)).toEqual([[3, 8, 60], [5, 8, 80], [3, 10, 0]])
    const varied = changeSet(list, 1, 3, { reps: 5 }, newId)
    expect(plain(addSet(varied, 1, newId).slice(1, -1))).toEqual([[3, 8, 80], [2, 5, 80]])
    expect(plain(removeSet(varied, 1, 3, newId))).toEqual([[3, 8, 60], [3, 8, 80], [3, 10, 0]])
  })

  test("the last set can't be taken away; the exercise is removed instead", () => {
    const one = [e(1, "Bench", 1, 8, 80)]
    expect(removeSet(one, 0, 0, newId)).toBe(one)
  })

  test("a different spelling of the name is kept with its sets", () => {
    const mixed = [e(1, "Bench", 1, 8, 80), e(2, "bench", 1, 8, 80)]
    expect(setsOf(mixed)).toHaveLength(2)
    expect(changeSet(mixed, 0, 1, { reps: 7 }, newId)).toMatchObject([{ name: "Bench", reps: 8 }, { name: "Bench", reps: 7 }])
  })
})

describe("formatSets", () => {
  const text = (entries, units = "metric") => formatSets(entries, units).replaceAll("\u00a0", " ")

  test("a long list is shortened to equal neighbours", () => {
    expect(text([e(1, "B", 900, 8, 80), e(2, "B", 100, 7, 80)])).toBe("900×8, 100×7 · 80 kg")
  })

  test("equal sets look as they always did", () => {
    expect(formatSets([e(1, "Bench", 4, 8, 80)], "metric")).toBe("4×8 · 80 kg")
    expect(formatSets([e(1, "Pull-up", 3, 8, 0)], "metric")).toBe("3×8")
  })

  test("different sets list their repetitions under each weight", () => {
    expect(text([e(1, "B", 2, 8, 80), e(2, "B", 1, 7, 80), e(3, "B", 1, 6, 75)])).toBe("8, 8, 7 · 80 kg + 1×6 · 75 kg")
    expect(text([e(1, "B", 1, 12, 0), e(2, "B", 1, 10, 0)])).toBe("12, 10")
    expect(text([e(1, "B", 1, 5, 60), e(2, "B", 3, 5, 100)])).toBe("1×5 · 60 kg + 3×5 · 100 kg")
  })
})

describe("workingSets: what to do again", () => {
  test("equal sets are themselves", () => {
    expect(workingSets([e(1, "B", 4, 8, 80)])).toEqual({ sets: 4, reps: 8, weight: 80 })
  })

  test("the weight with the most sets, the fewest repetitions done with it, and the sets close to it", () => {
    expect(workingSets([e(1, "B", 2, 8, 80), e(2, "B", 1, 7, 80), e(3, "B", 1, 6, 75)])).toEqual({ sets: 4, reps: 7, weight: 80, lighter: 1 })
  })

  test("lighter warm-up sets from an import don't count", () => {
    expect(workingSets([e(1, "B", 1, 10, 40), e(2, "B", 1, 5, 80), e(3, "B", 1, 5, 100)])).toEqual({ sets: 1, reps: 5, weight: 100 })
  })

  test("a heavier single after them isn't a working set", () => {
    expect(workingSets([e(1, "B", 4, 6, 82.5), e(2, "B", 1, 3, 90)])).toEqual({ sets: 4, reps: 6, weight: 82.5 })
  })

  test("no usable entry", () => {
    expect(workingSets([])).toBeNull()
  })
})
