import { afterEach, describe, test, expect, vi } from "vitest"
import {
  clearCopies,
  copyKey,
  loadHistoryCopy,
  loadPlanCopy,
  loadTemplatesCopy,
  loadWorkoutsCopy,
  saveHistoryCopy,
  savePlanCopy,
  saveTemplatesCopy,
  saveWorkoutsCopy,
} from "./deviceCopy"
import { createDefaultWeeklyPlan } from "./weeklyPlan"

const AT = "2026-12-22T17:05:00.000Z"
const row = (id, date, extra) => ({ id, user_id: "u1", date, type: "push", exercises: [{ id: 1, name: "Bench", sets: 3, reps: 5, weight: 80, rpe: 9 }], note: null, ...extra })

afterEach(() => vi.restoreAllMocks())

describe("the copy of the workouts", () => {
  test("comes back as it was, newest first, without the columns the app doesn't use", () => {
    const rows = [row("a", "2026-12-01"), row(7, "2026-12-08", { created_at: "x" })]
    expect(saveWorkoutsCopy(localStorage, "u1", { workouts: rows, at: AT })).toBe(true)
    expect(loadWorkoutsCopy(localStorage, "u1")).toEqual({ workouts: [row(7, "2026-12-08"), row("a", "2026-12-01")], at: AT, partial: false })
    expect(loadWorkoutsCopy(localStorage, "u2")).toBeNull()
  })

  test("an empty account is a copy too", () => {
    saveWorkoutsCopy(localStorage, "u1", { workouts: [], at: AT })
    expect(loadWorkoutsCopy(localStorage, "u1")).toEqual({ workouts: [], at: AT, partial: false })
  })

  test("past the limit the oldest are left out, and it says so, also after the next save", () => {
    const rows = [row("old", "2025-01-01"), row("new", "2026-12-01"), row("mid", "2026-01-01")]
    const maxChars = 2 * (JSON.stringify({ ...row("old", "2025-01-01"), user_id: undefined }).length + 1)
    saveWorkoutsCopy(localStorage, "u1", { workouts: rows, at: AT }, { maxChars })
    const copy = loadWorkoutsCopy(localStorage, "u1")
    expect(copy.partial).toBe(true)
    expect(copy.workouts.map((w) => w.id)).toEqual(["new", "mid"])
    saveWorkoutsCopy(localStorage, "u1", copy)
    expect(loadWorkoutsCopy(localStorage, "u1").partial).toBe(true)
  })

  test("broken values are ignored", () => {
    for (const value of ["{", "null", "[]", "5", '{"at":"nope","workouts":[]}', `{"at":"${AT}","workouts":{}}`]) {
      localStorage.setItem(copyKey("u1", "workouts"), value)
      expect(loadWorkoutsCopy(localStorage, "u1"), value).toBeNull()
    }
    const workouts = [null, 5, { id: "" }, { id: "x", exercises: "no" }, { id: "x", exercises: [null] }, { id: "x", note: {} }, row("ok", "2026-12-01")]
    localStorage.setItem(copyKey("u1", "workouts"), JSON.stringify({ at: AT, workouts }))
    expect(loadWorkoutsCopy(localStorage, "u1").workouts.map((w) => w.id)).toEqual(["ok"])
  })

  test("when the new copy doesn't fit, the old one goes: it would show deleted workouts", () => {
    saveWorkoutsCopy(localStorage, "u1", { workouts: [row("a", "2026-12-01")], at: AT })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError")
    })
    expect(saveWorkoutsCopy(localStorage, "u1", { workouts: [], at: AT })).toBe(false)
    expect(loadWorkoutsCopy(localStorage, "u1")).toBeNull()
  })

  test("no storage or a blocked one is no copy", () => {
    const blocked = new Proxy({}, { get() { throw new Error("blocked") } })
    for (const storage of [null, undefined, blocked]) {
      expect(saveWorkoutsCopy(storage, "u1", { workouts: [], at: AT })).toBe(false)
      expect(loadWorkoutsCopy(storage, "u1")).toBeNull()
      expect(loadPlanCopy(storage, "u1")).toBeNull()
      expect(() => clearCopies(storage)).not.toThrow()
    }
  })
})

test("the plan, its history and the templates come back checked", () => {
  const plan = createDefaultWeeklyPlan().map((d) => ({ ...d, type: "legs" }))
  const template = { id: "t", name: "Push A", type: "push", exercises: [{ name: "Bench", sets: 3, reps: 5, weight: 80 }] }
  expect([loadPlanCopy(localStorage, "u1"), loadHistoryCopy(localStorage, "u1"), loadTemplatesCopy(localStorage, "u1")]).toEqual([null, [], null])
  savePlanCopy(localStorage, "u1", plan)
  saveHistoryCopy(localStorage, "u1", [{ weekStart: "2026-12-07", plan }, { weekStart: "bad", plan }, null])
  saveTemplatesCopy(localStorage, "u1", [template, { name: "" }])
  expect(loadPlanCopy(localStorage, "u1")).toEqual(plan)
  expect(loadHistoryCopy(localStorage, "u1")).toEqual([{ weekStart: "2026-12-07", plan }])
  expect(loadTemplatesCopy(localStorage, "u1")).toEqual([template])
})

test("clearing removes every user's copies and nothing else", () => {
  for (const id of ["u1", "u2"]) {
    saveWorkoutsCopy(localStorage, id, { workouts: [], at: AT })
    savePlanCopy(localStorage, id, createDefaultWeeklyPlan())
  }
  localStorage.setItem("fitness.pendingWorkouts.u1", "[]")
  clearCopies(localStorage)
  expect(Object.keys(localStorage)).toEqual(["fitness.pendingWorkouts.u1"])
})
