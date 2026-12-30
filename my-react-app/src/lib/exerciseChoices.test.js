import { expect, test } from "vitest"
import { allExerciseNames, exerciseChoices, recognize } from "./exerciseChoices.js"

const log = [
  { date: "2026-12-01", type: "push", exercises: [{ name: "Bench Press (Barbell)" }, { name: "Landmine Press" }] },
  { date: "2026-12-08", type: "push", exercises: [{ name: "Floor Press" }, { name: "landmine press" }, { name: "" }, null] },
  { date: "2026-12-09", type: "legs", exercises: [{ name: "Belt Squat" }] },
]

test("own exercises of the type, the most recent first, then the built-in ones without them", () => {
  const { own, more } = exerciseChoices(log, "push")
  expect(own).toEqual(["Floor Press", "landmine press", "Bench Press (Barbell)"])
  expect(more).toHaveLength(1)
  expect(more[0].label).toBe("Push")
  expect(more[0].names).toContain("Pec Deck Fly")
  expect(more[0].names).not.toContain("Bench Press (Barbell)")
})

test("a full body workout has the exercises of all types", () => {
  const { own, more } = exerciseChoices(log, "fullbody")
  expect(own).toEqual([])
  expect(more.map(({ label }) => label)).toEqual(["Push", "Pull", "Legs", "Core", "Other"])
})

test("at most twenty own ones, and nothing breaks without a history", () => {
  const many = [{ date: "2026-12-01", type: "core", exercises: Array.from({ length: 30 }, (_, i) => ({ name: `E${i}` })) }]
  expect(exerciseChoices(many, "core").own).toHaveLength(20)
  expect(exerciseChoices(undefined, "nothing")).toEqual({ own: [], more: [] })
})

test("a typed name", () => {
  const names = allExerciseNames(log)
  expect(names.filter((name) => /landmine/i.test(name))).toEqual(["Landmine Press"])
  expect(recognize(" floor press ", names)).toEqual({ known: "Floor Press" })
  expect(recognize("Barbell Bench Press", names)).toEqual({ similar: "Bench Press (Barbell)" })
  expect(recognize("Zercher Squat", names)).toEqual({})
  expect(recognize(" ", names)).toEqual({})
})
