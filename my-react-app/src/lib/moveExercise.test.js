import { expect, test } from "vitest"
import { moveExercise } from "./setLog"

const ex = (name, id) => ({ id, name, sets: 1, reps: 5, weight: 10 })
const LIST = [ex("A", 1), ex("A", 2), ex("B", 3), ex("C", 4), ex("C", 5)]
const ids = (list) => list.map((e) => e.id).join("")

test("moves an exercise with all its sets by one place", () => {
  expect(ids(moveExercise(LIST, 0, 1))).toBe("31245")
  expect(ids(moveExercise(LIST, 3, -1))).toBe("12453")
  expect(ids(LIST)).toBe("12345")
})

test("not over the ends, and not one that isn't there", () => {
  for (const [start, by] of [[0, -1], [3, 1], [1, 1], [9, 1]]) expect(moveExercise(LIST, start, by)).toBe(LIST)
})
