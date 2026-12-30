import { describe, test, expect } from "vitest"
import { draftRestoredText, draftKey, sanitizeDraft, loadDraft, saveDraft, clearDraft, MAX_DRAFT_EXERCISES } from "./workoutDraft"

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    data,
  }
}

const throwingStorage = {
  getItem: () => {
    throw new Error("blocked")
  },
  setItem: () => {
    throw new Error("quota")
  },
  removeItem: () => {
    throw new Error("blocked")
  },
}

const bench = { id: 1, name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 87.5 }
const values = { date: "2026-12-13", type: "push", exercises: [bench], note: "RPE 8" }
const AT = "2026-12-13T13:05:00.000Z"

describe("workoutDraft", () => {
  test("the key is per user", () => {
    expect(draftKey("u1")).toBe("fitness.workoutDraft.u1")
    expect(draftKey("u1")).not.toBe(draftKey("u2"))
  })

  test("keeps how many sets are ticked off, only for its exercises and up to their sets", () => {
    const row = { id: 2, name: "Dip", sets: 3, reps: 8, weight: 0 }
    const read = (done) => sanitizeDraft({ ...values, exercises: [bench, row], done })?.done
    expect(read({ 1: 4, 2: 1 })).toEqual({ 1: 4, 2: 1 })
    expect(read({ 1: 5, 2: 0, 9: 1 })).toBeUndefined()
    expect(read({ 1: "2", 2: 1.5 })).toBeUndefined()
    for (const broken of [null, "x", [], 3]) expect(read(broken)).toBeUndefined()
    const storage = memoryStorage()
    saveDraft(storage, "u1", { ...values, done: { 1: 2 } }, { at: AT })
    expect(loadDraft(storage, "u1").done).toEqual({ 1: 2 })
  })

  test("save and load round trip", () => {
    const storage = memoryStorage()
    const saved = saveDraft(storage, "u1", values, { at: AT })
    expect(saved).toEqual({ ...values, savedAt: AT })
    expect(loadDraft(storage, "u1")).toEqual({ ...values, savedAt: AT })
    expect(loadDraft(storage, "u2")).toBeNull()
  })

  test("a draft without exercises and note is removed, not stored", () => {
    const storage = memoryStorage()
    saveDraft(storage, "u1", values, { at: AT })
    expect(saveDraft(storage, "u1", { ...values, exercises: [], note: "  " }, { at: AT })).toBeNull()
    expect(storage.data.size).toBe(0)
  })

  test("a note alone is enough to keep a draft", () => {
    const storage = memoryStorage()
    expect(saveDraft(storage, "u1", { ...values, exercises: [] }, { at: AT })?.note).toBe("RPE 8")
  })

  test("clearDraft removes only that user's draft", () => {
    const storage = memoryStorage()
    saveDraft(storage, "u1", values, { at: AT })
    saveDraft(storage, "u2", values, { at: AT })
    clearDraft(storage, "u1")
    expect(loadDraft(storage, "u1")).toBeNull()
    expect(loadDraft(storage, "u2")).not.toBeNull()
  })

  test("broken JSON and foreign values read as no draft", () => {
    const storage = memoryStorage()
    storage.setItem(draftKey("u1"), "{not json")
    expect(loadDraft(storage, "u1")).toBeNull()
    for (const v of [null, 42, "x", [], { date: "2026-12-13" }]) expect(sanitizeDraft(v)).toBeNull()
  })

  test("sanitizing keeps only valid exercises, a known type and a real date", () => {
    const draft = sanitizeDraft({
      date: "2026-02-30",
      type: "cardio",
      note: 5,
      savedAt: "yesterday",
      exercises: [
        bench,
        { name: "  ", sets: 3, reps: 10, weight: 0 },
        { name: "Row", sets: 0, reps: 10, weight: 0 },
        { name: "Row", sets: 3, reps: 1.5, weight: 0 },
        { name: "Row", sets: 3, reps: 10, weight: -1001 },
        { name: "Row", sets: 3, reps: 10, weight: 1001 },
        { name: "Dip", sets: "3", reps: "8", weight: "0" },
        "Squat",
      ],
    })
    expect(draft.date).toBe("")
    expect(draft.type).toBe("push")
    expect(draft.note).toBe("")
    expect(draft.savedAt).toBeNull()
    expect(draft.exercises.map((e) => e.name)).toEqual(["Bench Press (Barbell)", "Dip"])
    expect(draft.exercises[1]).toMatchObject({ sets: 3, reps: 8, weight: 0 })
    expect(draft.exercises[1].id).toBeDefined()
  })

  test("exercises get distinct ids when theirs are missing or repeated", () => {
    const draft = sanitizeDraft({ ...values, exercises: [{ ...bench, id: 7 }, { ...bench, id: 7 }, { ...bench, id: undefined }] })
    expect(new Set(draft.exercises.map((e) => e.id)).size).toBe(3)
  })

  test("ticked-off sets count through all entries of an exercise", () => {
    const exercises = [{ ...bench, id: 1, sets: 2 }, { ...bench, id: 2, sets: 1, reps: 5 }, { ...bench, id: 3, name: "Dips", sets: 2 }]
    expect(sanitizeDraft({ ...values, exercises, done: { 1: 3, 3: 1 } }).done).toEqual({ 1: 3, 3: 1 })
    expect(sanitizeDraft({ ...values, exercises, done: { 1: 2, 2: 1 } }).done).toEqual({ 1: 3 })
    expect(sanitizeDraft({ ...values, exercises, done: { 1: 4 } }).done).toBeUndefined()
  })

  test("long names and notes are cut, and too many exercises capped", () => {
    const many = Array.from({ length: MAX_DRAFT_EXERCISES + 5 }, (_, i) => ({ ...bench, id: i }))
    const draft = sanitizeDraft({ ...values, note: "x".repeat(5000), exercises: [{ ...bench, name: "y".repeat(500) }, ...many] })
    expect(draft.exercises).toHaveLength(MAX_DRAFT_EXERCISES)
    expect(draft.exercises[0].name).toHaveLength(100)
    expect(draft.note).toHaveLength(2000)
  })

  test("storage that throws never breaks the form", () => {
    expect(loadDraft(throwingStorage, "u1")).toBeNull()
    expect(saveDraft(throwingStorage, "u1", values, { at: AT })).toBeNull()
    expect(() => clearDraft(throwingStorage, "u1")).not.toThrow()
    expect(loadDraft(null, "u1")).toBeNull()
  })

  test("the restored sentence uses local time and Czech v / ve", () => {
    const at = (h, m) => new Date(2026, 11, 13, h, m).toISOString()
    expect(draftRestoredText(at(14, 5))).toBe("Neuložený trénink z 13. 12. ve 14:05 je zpátky.")
    expect(draftRestoredText(at(9, 30))).toBe("Neuložený trénink z 13. 12. v 9:30 je zpátky.")
    expect(draftRestoredText(at(21, 0))).toBe("Neuložený trénink z 13. 12. ve 21:00 je zpátky.")
    expect(draftRestoredText(at(0, 7))).toBe("Neuložený trénink z 13. 12. v 0:07 je zpátky.")
    expect(draftRestoredText(null)).toBe("Neuložený trénink je zpátky.")
    expect(draftRestoredText("nonsense")).toBe("Neuložený trénink je zpátky.")
  })
})
