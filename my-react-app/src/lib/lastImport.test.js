import { test, describe, expect } from "vitest"
import {
  sanitizeLastImport,
  loadLastImport,
  saveLastImport,
  clearLastImport,
  presentImportIds,
  deleteWorkoutsByIds,
  lastImportKey,
  MAX_IMPORT_IDS,
  DELETE_BATCH,
} from "./lastImport.js"

function memoryStorage() {
  const data = new Map()
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  }
}

const AT = "2026-12-01T14:05:00.000Z"

describe("sanitizeLastImport", () => {
  test("keeps ids (numbers or strings), the file name and the time", () => {
    expect(sanitizeLastImport({ fileName: "strong.csv", at: AT, ids: [1, "a-b", 1, null, {}, 1.5, "x".repeat(65)] })).toEqual({
      fileName: "strong.csv",
      at: AT,
      ids: [1, "a-b"],
    })
  })

  test("no ids or no valid time is no record; long lists and names are cut", () => {
    expect(sanitizeLastImport({ at: AT, ids: [] })).toBeNull()
    expect(sanitizeLastImport({ at: "yesterday", ids: [1] })).toBeNull()
    expect(sanitizeLastImport("x")).toBeNull()
    expect(sanitizeLastImport(null)).toBeNull()
    const many = sanitizeLastImport({ at: AT, ids: Array.from({ length: MAX_IMPORT_IDS + 5 }, (_, i) => i + 1), fileName: "f".repeat(300) })
    expect(many.ids).toHaveLength(MAX_IMPORT_IDS)
    expect(many.fileName).toHaveLength(200)
    expect(sanitizeLastImport({ at: AT, ids: [1], fileName: 5 }).fileName).toBe("")
  })
})

describe("storage", () => {
  test("is kept per user and survives a reload", () => {
    const storage = memoryStorage()
    const saved = saveLastImport(storage, "u1", { fileName: "a.csv", ids: [3, 4], at: AT })
    expect(saved).toEqual({ fileName: "a.csv", at: AT, ids: [3, 4] })
    expect([...storage.data.keys()]).toEqual([lastImportKey("u1")])
    expect(loadLastImport(storage, "u1")).toEqual(saved)
    expect(loadLastImport(storage, "u2")).toBeNull()

    clearLastImport(storage, "u1")
    expect(loadLastImport(storage, "u1")).toBeNull()
  })

  test("saving no ids removes the record; broken or missing storage doesn't throw", () => {
    const storage = memoryStorage()
    saveLastImport(storage, "u1", { ids: [1], at: AT })
    expect(saveLastImport(storage, "u1", { ids: [], at: AT })).toBeNull()
    expect(storage.data.size).toBe(0)

    storage.setItem(lastImportKey("u1"), "{not json")
    expect(loadLastImport(storage, "u1")).toBeNull()
    const throwing = { getItem: () => { throw new Error("denied") }, setItem: () => { throw new Error("full") }, removeItem: () => { throw new Error("denied") } }
    expect(loadLastImport(throwing, "u1")).toBeNull()
    expect(saveLastImport(throwing, "u1", { ids: [1], at: AT })).toBeNull()
    expect(() => clearLastImport(throwing, "u1")).not.toThrow()
    expect(loadLastImport(undefined, "u1")).toBeNull()
  })

  test("the time defaults to now", () => {
    const saved = saveLastImport(memoryStorage(), "u1", { ids: [1] })
    expect(Date.now() - Date.parse(saved.at)).toBeLessThan(5000)
  })
})

describe("presentImportIds", () => {
  test("only the import's workouts still in the list, matching ids as text", () => {
    const record = { fileName: "", at: AT, ids: [1, 2, "3"] }
    expect(presentImportIds(record, [{ id: 2 }, { id: 3 }, { id: 9 }])).toEqual([2, "3"])
    expect(presentImportIds(null, [{ id: 1 }])).toEqual([])
    expect(presentImportIds(record, undefined)).toEqual([])
  })
})

describe("deleteWorkoutsByIds", () => {
  function fakeClient(failOnBatch = -1) {
    const batches = []
    return {
      batches,
      from(table) {
        const call = { table, filters: [] }
        const builder = {
          delete: () => builder,
          in: (col, values) => (call.filters.push(["in", col, values]), builder),
          eq: (col, value) => (call.filters.push(["eq", col, value]), builder),
          then(resolve) {
            batches.push(call)
            resolve({ error: batches.length - 1 === failOnBatch ? { message: "timeout" } : null })
          },
        }
        return builder
      },
    }
  }

  test("deletes the user's workouts in batches", async () => {
    const ids = Array.from({ length: DELETE_BATCH * 2 + 1 }, (_, i) => i + 1)
    const client = fakeClient()
    expect(await deleteWorkoutsByIds(client, "u1", ids)).toEqual(ids)
    expect(client.batches.map((b) => b.filters[0][2].length)).toEqual([DELETE_BATCH, DELETE_BATCH, 1])
    expect(client.batches[0]).toEqual({ table: "workouts", filters: [["in", "id", ids.slice(0, DELETE_BATCH)], ["eq", "user_id", "u1"]] })
  })

  test("a failed batch throws with the ids deleted before it", async () => {
    const ids = Array.from({ length: DELETE_BATCH + 5 }, (_, i) => i + 1)
    const error = await deleteWorkoutsByIds(fakeClient(1), "u1", ids).catch((e) => e)
    expect(error.message).toBe("timeout")
    expect(error.deleted).toEqual(ids.slice(0, DELETE_BATCH))
  })

  test("nothing to delete is no request", async () => {
    const client = fakeClient()
    expect(await deleteWorkoutsByIds(client, "u1", [])).toEqual([])
    expect(client.batches).toHaveLength(0)
  })
})
