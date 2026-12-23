import { describe, expect, test } from "vitest"
import {
  MAX_CHANGES,
  changesKey,
  changesText,
  conflictsText,
  loadChanges,
  queueChange,
  queueMark,
  readQueue,
  refusedChangesText,
  sameVersion,
  withQueue,
} from "./pendingChanges"
import { addPending } from "./pendingWorkouts"

const USER = "u1"
const v = (note, extra = {}) => ({ date: "2026-12-20", type: "push", exercises: [{ id: 1, name: "Dips", sets: 3, reps: 150, weight: 0, tempo: "3-1-1" }], note, ...extra })
const full = { getItem: () => null, setItem: () => { throw new Error("quota") }, removeItem() {} }

describe("the queue of changes", () => {
  test("keeps exercises as they are, also ones today's form wouldn't take", () => {
    queueChange(localStorage, USER, { id: "w", from: v("a"), next: v("b") })
    expect(loadChanges(localStorage, USER)[0].next).toEqual(v("b"))
  })

  test("says when it can't keep a change", () => {
    expect(queueChange(full, USER, { id: "w", from: v("a"), next: v("b") })).toBe("storage")
    expect(queueChange(undefined, USER, { id: "w", from: v("a"), next: v("b") })).toBe("storage")
    for (let i = 0; i < MAX_CHANGES; i++) expect(queueChange(localStorage, USER, { id: `w${i}`, from: v("a"), next: v("b") })).toBe("")
    expect(queueChange(localStorage, USER, { id: "one more", from: v("a"), next: v("b") })).toBe("full")
    expect(queueChange(localStorage, USER, { id: "w3", from: v("b"), next: v("c") })).toBe("")
  })

  test("ignores what isn't a change", () => {
    const good = { id: 7, base: v("a"), known: [], next: null, queuedAt: "" }
    const bad = [null, 5, {}, { ...good, id: "" }, { ...good, known: undefined }, { ...good, next: undefined }, { ...good, base: { exercises: "x" } }, { ...good, next: { exercises: [null] } }]
    localStorage.setItem(changesKey(USER), JSON.stringify([...bad, good]))
    expect(loadChanges(localStorage, USER)).toEqual([good])
    localStorage.setItem(changesKey(USER), "{")
    expect(loadChanges(localStorage, USER)).toEqual([])
  })

  test("sameVersion: nothing is only the same as nothing", () => {
    expect(sameVersion(null, undefined)).toBe(true)
    expect(sameVersion(null, v("a"))).toBe(false)
    expect(sameVersion(v(""), v(null))).toBe(true)
    expect(sameVersion(v("a"), v("a", { exercises: [] }))).toBe(false)
  })
})

describe("showing it", () => {
  const rows = [
    { id: "w1", user_id: USER, created_at: "x", ...v("one") },
    { id: "w2", user_id: USER, ...v("two") },
    { id: "w3", user_id: "someone-else", ...v("not yours") },
  ]

  test("lays the changes over the loaded workouts", () => {
    addPending(localStorage, USER, { id: "n1", ...v("new"), exercises: [] })
    queueChange(localStorage, USER, { id: "w1", from: rows[0], next: v("edited") })
    queueChange(localStorage, USER, { id: "w2", from: rows[1], next: null })
    queueChange(localStorage, USER, { id: "not loaded", from: v("x"), next: v("y") })
    const list = withQueue(rows, readQueue(localStorage, USER), USER)
    expect(list.map((w) => [w.id, w.note, queueMark(w)])).toEqual([
      ["n1", "new", "Čeká na připojení"],
      ["not loaded", "y", "Úprava čeká na připojení"],
      ["w1", "edited", "Úprava čeká na připojení"],
      ["w2", "two", "Smaže se po připojení"],
    ])
    expect(list[2].created_at).toBe("x")
  })

  test("uses the Czech plural", () => {
    expect([1, 2, 5].map(changesText)).toEqual(["1 změna čeká na připojení.", "2 změny čekají na připojení.", "5 změn čeká na připojení."])
    expect([1, 3, 6].map(refusedChangesText)).toEqual(["1 změnu server odmítl.", "3 změny server odmítl.", "6 změn server odmítl."])
    expect([1, 4].map(conflictsText)).toEqual(["1 změna čeká na tvoje rozhodnutí.", "4 změny čekají na tvoje rozhodnutí."])
  })
})
