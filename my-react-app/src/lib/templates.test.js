import { test, describe, expect, vi } from "vitest"
import {
  normalizeTemplate,
  sortTemplates,
  templateNameError,
  templateFromWorkout,
  findTemplate,
  templateSaveName,
  withTemplate,
  loadTemplates,
  saveTemplate,
  deleteTemplate,
  TEMPLATES_TABLE,
  MAX_TEMPLATE_EXERCISES,
} from "./templates.js"

const bench = { name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 85 }

// A fake client recording the calls of one query.
function fakeClient(result) {
  const calls = []
  const builder = {}
  for (const method of ["select", "eq", "upsert", "delete", "single"]) {
    builder[method] = (...args) => {
      calls.push([method, ...args])
      return builder
    }
  }
  builder.then = (resolve) => resolve(result)
  return { calls, from: (table) => (calls.push(["from", table]), builder) }
}

describe("normalizeTemplate", () => {
  test("cleans names and numbers, drops nameless exercises, keeps known types", () => {
    expect(
      normalizeTemplate({
        id: 7,
        name: "  Push A ",
        type: "push",
        exercises: [{ id: 1, name: " Bench Press (Barbell) ", sets: "4", reps: 6, weight: "85" }, { name: "", sets: 3 }, { name: "Dips", sets: 0, reps: -2, weight: "x" }],
      }),
    ).toEqual({
      id: 7,
      name: "Push A",
      type: "push",
      exercises: [
        { name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 85 },
        { name: "Dips", sets: 1, reps: 1, weight: 0 },
      ],
    })
  })

  test("unknown types become other; no name or no exercise is no template; at most 30 exercises", () => {
    expect(normalizeTemplate({ name: "X", type: "cardio", exercises: [bench] }).type).toBe("other")
    expect(normalizeTemplate({ name: " ", exercises: [bench] })).toBeNull()
    expect(normalizeTemplate({ name: "X", exercises: [] })).toBeNull()
    expect(normalizeTemplate({ name: "X", exercises: "nope" })).toBeNull()
    expect(normalizeTemplate(null)).toBeNull()
    const many = Array.from({ length: 40 }, (_, i) => ({ ...bench, name: `E${i}` }))
    expect(normalizeTemplate({ name: "X", exercises: many }).exercises).toHaveLength(MAX_TEMPLATE_EXERCISES)
  })
})

describe("names", () => {
  const list = sortTemplates([
    { id: 2, name: "Push B", type: "push", exercises: [bench] },
    { id: 1, name: "Legs A", type: "legs", exercises: [bench] },
    { id: 3, name: "Čtvrtek", type: "other", exercises: [bench] },
  ])

  test("sorted the Czech way", () => {
    expect(list.map((t) => t.name)).toEqual(["Čtvrtek", "Legs A", "Push B"])
  })

  test("errors for empty and too long names", () => {
    expect(templateNameError("Push A")).toBe("")
    expect(templateNameError("   ")).toBe("Zadej název šablony.")
    expect(templateNameError("x".repeat(41))).toBe("Název může mít nejvýš 40 znaků.")
  })

  test("found and saved under an existing spelling in any case", () => {
    expect(findTemplate(list, " push b ")?.id).toBe(2)
    expect(findTemplate(list, "Push C")).toBeNull()
    expect(templateSaveName(list, "push b")).toBe("Push B")
    expect(templateSaveName(list, " Push C ")).toBe("Push C")
  })

  test("a saved template replaces the one with its name and keeps the order", () => {
    const saved = { id: 9, name: "Push B", type: "push", exercises: [bench, bench] }
    expect(withTemplate(list, saved).map((t) => [t.id, t.name])).toEqual([
      [3, "Čtvrtek"],
      [1, "Legs A"],
      [9, "Push B"],
    ])
  })
})

describe("templateFromWorkout", () => {
  test("takes the type and exercises without the app's ids", () => {
    const workout = { id: 5, date: "2026-11-24", type: "push", note: "x", exercises: [{ id: 0.5, ...bench }] }
    expect(templateFromWorkout(workout, "Push A")).toEqual({ id: null, name: "Push A", type: "push", exercises: [bench] })
    expect(templateFromWorkout({ type: "push", exercises: [] }, "Push A")).toBeNull()
  })

  test("an exercise whose sets differ gets one target", () => {
    const workout = { type: "push", exercises: [bench, { ...bench, sets: 1, reps: 5 }, { ...bench, name: "Dips", weight: 0 }] }
    expect(templateFromWorkout(workout, "Push A").exercises).toEqual([
      { ...bench, sets: 5, reps: 5 },
      { ...bench, name: "Dips", weight: 0 },
    ])
  })
})

describe("the database calls", () => {
  test("loads the user's templates, normalised and sorted", async () => {
    const client = fakeClient({ data: [{ id: 2, name: "Push", type: "push", exercises: [bench] }, { id: 1, name: "Legs", type: "legs", exercises: [bench] }, { id: 3, name: "", exercises: [] }], error: null })
    const list = await loadTemplates(client, "u1")
    expect(list.map((t) => t.name)).toEqual(["Legs", "Push"])
    expect(client.calls).toEqual([["from", TEMPLATES_TABLE], ["select", "*"], ["eq", "user_id", "u1"]])
  })

  test("a load error is thrown, e.g. before the migration is run", async () => {
    const client = fakeClient({ data: null, error: { message: 'relation "workout_templates" does not exist' } })
    await expect(loadTemplates(client, "u1")).rejects.toEqual({ message: 'relation "workout_templates" does not exist' })
  })

  test("saves with an upsert on user and name, returning the saved row", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-30T10:00:00Z") })
    try {
      const client = fakeClient({ data: { id: 4, name: "Push A", type: "push", exercises: [bench] }, error: null })
      const saved = await saveTemplate(client, "u1", { name: "Push A", type: "push", exercises: [{ id: 1, ...bench }] })
      expect(saved).toEqual({ id: 4, name: "Push A", type: "push", exercises: [bench] })
      expect(client.calls[1]).toEqual([
        "upsert",
        { user_id: "u1", name: "Push A", type: "push", exercises: [bench], updated_at: "2026-11-30T10:00:00.000Z" },
        { onConflict: "user_id,name" },
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  test("refuses to save an empty template and throws database errors", async () => {
    await expect(saveTemplate(fakeClient({}), "u1", { name: "X", exercises: [] })).rejects.toThrow(/aspoň jeden cvik/)
    const failing = fakeClient({ data: null, error: { message: "denied" } })
    await expect(saveTemplate(failing, "u1", { name: "X", exercises: [bench] })).rejects.toEqual({ message: "denied" })
  })

  test("deletes by id within the user's rows", async () => {
    const client = fakeClient({ error: null })
    await deleteTemplate(client, "u1", 4)
    expect(client.calls).toEqual([["from", TEMPLATES_TABLE], ["delete"], ["eq", "id", 4], ["eq", "user_id", "u1"]])
    await expect(deleteTemplate(fakeClient({ error: { message: "x" } }), "u1", 4)).rejects.toEqual({ message: "x" })
  })
})
