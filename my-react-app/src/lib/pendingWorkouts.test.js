import { describe, test, expect } from "vitest"
import {
  pendingKey,
  isNetworkError,
  loadPending,
  addPending,
  removePending,
  markRefused,
  pendingRow,
  isRefusal,
  refusedText,
  MAX_PENDING,
  pendingText,
} from "./pendingWorkouts"

function memoryStorage(initial = {}) {
  const data = { ...initial }
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v)
    },
    removeItem: (k) => {
      delete data[k]
    },
    data,
  }
}

const throwing = {
  getItem() {
    throw new Error("blocked")
  },
  setItem() {
    throw new Error("full")
  },
  removeItem() {
    throw new Error("blocked")
  },
}

const workout = (id, extra = {}) => ({
  id,
  date: "2026-12-18",
  type: "push",
  exercises: [{ id: 1, name: "Bench Press (Barbell)", sets: 3, reps: 8, weight: 80 }],
  note: "",
  ...extra,
})

describe("isNetworkError", () => {
  test("is true when the browser says it is offline, whatever the error", () => {
    expect(isNetworkError({ message: "anything" }, { onLine: false })).toBe(true)
  })

  test("knows the fetch failures of Chrome, Firefox, Safari and Node", () => {
    for (const message of [
      "TypeError: Failed to fetch",
      "NetworkError when attempting to fetch resource.",
      "Load failed",
      "fetch failed",
    ]) {
      expect(isNetworkError({ message }, { onLine: true })).toBe(true)
    }
  })

  test("is false for an answer from the server", () => {
    expect(isNetworkError({ message: "new row violates row-level security policy" }, { onLine: true })).toBe(false)
    expect(isNetworkError(null, { onLine: true })).toBe(false)
    expect(isNetworkError({ message: "offline" }, undefined)).toBe(false)
  })
})

test("isRefusal: only answers about the workout itself", () => {
  for (const status of [400, 403, 409, 413, 422]) expect(isRefusal(status)).toBe(true)
  for (const status of [undefined, 0, 401, 404, 408, 429, 500, 503]) expect(isRefusal(status)).toBe(false)
})

describe("the queue of workouts waiting for a connection", () => {
  test("keeps workouts per user, newest first", () => {
    const storage = memoryStorage()
    addPending(storage, "u1", workout("a"), { at: "2026-12-18T10:00:00.000Z" })
    addPending(storage, "u1", workout("b"), { at: "2026-12-18T10:05:00.000Z" })
    addPending(storage, "u2", workout("c"))
    expect(loadPending(storage, "u1").map((w) => w.id)).toEqual(["b", "a"])
    expect(loadPending(storage, "u2").map((w) => w.id)).toEqual(["c"])
    expect(loadPending(storage, "u1")[0]).toMatchObject({
      date: "2026-12-18",
      type: "push",
      note: "",
      queuedAt: "2026-12-18T10:05:00.000Z",
    })
    expect(Object.keys(storage.data)).toEqual([pendingKey("u1"), pendingKey("u2")])
  })

  test("adding the same id again replaces it instead of making two", () => {
    const storage = memoryStorage()
    addPending(storage, "u1", workout("a"))
    addPending(storage, "u1", workout("a", { note: "second" }))
    expect(loadPending(storage, "u1")).toHaveLength(1)
    expect(loadPending(storage, "u1")[0].note).toBe("second")
  })

  test("removing the last one removes the key", () => {
    const storage = memoryStorage()
    addPending(storage, "u1", workout("a"))
    addPending(storage, "u1", workout("b"))
    expect(removePending(storage, "u1", "a").map((w) => w.id)).toEqual(["b"])
    removePending(storage, "u1", "b")
    expect(storage.data).toEqual({})
  })

  test("drops what isn't a workout: no id, no real date, nothing logged", () => {
    const storage = memoryStorage({
      [pendingKey("u1")]: JSON.stringify([
        workout("ok"),
        workout(""),
        workout(42),
        workout("bad-date", { date: "2026-02-30" }),
        workout("empty", { exercises: [], note: "  " }),
        "junk",
        null,
      ]),
    })
    expect(loadPending(storage, "u1").map((w) => w.id)).toEqual(["ok"])
  })

  test("cleans the exercises like the draft does", () => {
    const storage = memoryStorage()
    addPending(storage, "u1", workout("a", {
      type: "nonsense",
      exercises: [
        { id: 1, name: "  Row  ", sets: 3, reps: 10, weight: 50 },
        { id: 2, name: "Bad", sets: 0, reps: 10, weight: 50 },
      ],
    }))
    const [w] = loadPending(storage, "u1")
    expect(w.type).toBe("push")
    expect(w.exercises).toEqual([{ id: 1, name: "Row", sets: 3, reps: 10, weight: 50 }])
  })

  test(`takes at most ${MAX_PENDING} and never drops one to make room`, () => {
    const storage = memoryStorage()
    for (let i = 0; i < MAX_PENDING; i++) expect(addPending(storage, "u1", workout(`w${i}`))).not.toBeNull()
    expect(addPending(storage, "u1", workout("extra"))).toBeNull()
    const ids = loadPending(storage, "u1").map((w) => w.id)
    expect(ids).toHaveLength(MAX_PENDING)
    expect(ids).toContain("w0")
    expect(ids).not.toContain("extra")
    // One that is already in the queue can still be replaced.
    expect(addPending(storage, "u1", workout("w0", { note: "again" }))).not.toBeNull()
  })

  test("keeps why the server refused one, but doesn't send it", () => {
    const storage = memoryStorage()
    addPending(storage, "u1", workout("a"))
    addPending(storage, "u1", workout("b"))
    markRefused(storage, "u1", "a", "x".repeat(400))
    const [b, a] = loadPending(storage, "u1")
    expect(a.refusal).toHaveLength(300)
    expect(b).not.toHaveProperty("refusal")
    expect(pendingRow(a)).not.toHaveProperty("refusal")
    expect(() => markRefused(throwing, "u1", "a", "no")).not.toThrow()
  })

  test("broken JSON, a non-list or a storage that throws gives an empty queue", () => {
    expect(loadPending(memoryStorage({ [pendingKey("u1")]: "{nope" }), "u1")).toEqual([])
    expect(loadPending(memoryStorage({ [pendingKey("u1")]: '{"id":"a"}' }), "u1")).toEqual([])
    expect(loadPending(throwing, "u1")).toEqual([])
    expect(loadPending(null, "u1")).toEqual([])
  })

  test("addPending returns null when the storage can't keep it", () => {
    expect(addPending(throwing, "u1", workout("a"))).toBeNull()
    expect(addPending(memoryStorage(), "u1", workout("a", { date: "x" }))).toBeNull()
  })
})

describe("pendingText", () => {
  test("refusedText uses the same plurals", () => {
    expect([1, 2, 5].map(refusedText)).toEqual([
      "1 trénink server odmítl.",
      "2 tréninky server odmítl.",
      "5 tréninků server odmítl.",
    ])
  })

  test("uses the Czech plural for 1, 2–4 and 5+", () => {
    expect(pendingText(1)).toBe("1 trénink čeká na připojení.")
    expect(pendingText(3)).toBe("3 tréninky čekají na připojení.")
    expect(pendingText(5)).toBe("5 tréninků čeká na připojení.")
    expect(pendingText(20)).toBe("20 tréninků čeká na připojení.")
  })
})
