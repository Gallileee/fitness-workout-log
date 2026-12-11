/* global process */
import { test, describe, expect } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import {
  EXERCISE_MUSCLES_TABLE,
  SYNCED_KEY,
  browserCopyIsFromAccount,
  createSerialQueue,
  loadExerciseMuscles,
  missingFromAccount,
  musclesFromRows,
  saveExerciseMuscle,
  syncExerciseMuscles,
  withEdits,
} from "./exerciseMusclesStore.js"
import { MUSCLE_CHOICES } from "./muscles.js"

// A fake client: each query records its calls and answers with the next result in `results`.
function fakeClient(...results) {
  const calls = []
  const from = (table) => {
    const query = [["from", table]]
    calls.push(query)
    const result = results.shift() ?? { data: null, error: null }
    const builder = {}
    for (const method of ["select", "eq", "upsert", "delete"]) {
      builder[method] = (...args) => {
        query.push([method, ...args])
        return builder
      }
    }
    builder.then = (resolve) => resolve(result)
    return builder
  }
  return { calls, from }
}

function memoryStorage(initial = {}) {
  const items = { ...initial }
  return {
    items,
    getItem: (key) => (key in items ? items[key] : null),
    setItem: (key, value) => {
      items[key] = String(value)
    },
  }
}

const rows = (map) => Object.entries(map).map(([exercise_name, muscle]) => ({ exercise_name, muscle }))

describe("musclesFromRows", () => {
  test("builds the map and drops bad rows like the preferences do", () => {
    expect(
      musclesFromRows([
        { exercise_name: "sled push", muscle: "quads" },
        { exercise_name: "farmer carry", muscle: "none" },
        { exercise_name: "odd", muscle: "neck" },
        { exercise_name: 5, muscle: "abs" },
        null,
      ]),
    ).toEqual({ "sled push": "quads", "farmer carry": "none" })
    expect(musclesFromRows(null)).toEqual({})
  })
})

describe("the database calls", () => {
  test("load reads the user's rows; a database error is thrown", async () => {
    const client = fakeClient({ data: rows({ "sled push": "quads" }), error: null })
    expect(await loadExerciseMuscles(client, "u1")).toEqual({ "sled push": "quads" })
    expect(client.calls[0]).toEqual([["from", EXERCISE_MUSCLES_TABLE], ["select", "exercise_name, muscle"], ["eq", "user_id", "u1"]])

    const missing = { message: 'relation "public.exercise_muscles" does not exist' }
    await expect(loadExerciseMuscles(fakeClient({ data: null, error: missing }), "u1")).rejects.toBe(missing)
  })

  test("a choice is upserted under the name's key, on user and name", async () => {
    const client = fakeClient({ error: null })
    await saveExerciseMuscle(client, "u1", "  Sled Push ", "quads")
    const [, [method, payload, options]] = client.calls[0]
    expect(method).toBe("upsert")
    expect(payload).toMatchObject({ user_id: "u1", exercise_name: "sled push", muscle: "quads" })
    expect(Date.parse(payload.updated_at)).not.toBeNaN()
    expect(options).toEqual({ onConflict: "user_id,exercise_name" })
  })

  test("'' deletes the user's row for the name; 'none' is saved", async () => {
    const client = fakeClient({ error: null }, { error: null })
    await saveExerciseMuscle(client, "u1", "Sled Push", "")
    expect(client.calls[0]).toEqual([["from", EXERCISE_MUSCLES_TABLE], ["delete"], ["eq", "user_id", "u1"], ["eq", "exercise_name", "sled push"]])
    await saveExerciseMuscle(client, "u1", "Farmer Carry", "none")
    expect(client.calls[1][1][1]).toMatchObject({ exercise_name: "farmer carry", muscle: "none" })
  })

  test("a blank name does nothing; errors are thrown", async () => {
    const client = fakeClient()
    await saveExerciseMuscle(client, "u1", "  ", "quads")
    expect(client.calls).toEqual([])
    const denied = { message: "denied" }
    await expect(saveExerciseMuscle(fakeClient({ error: denied }), "u1", "x", "abs")).rejects.toBe(denied)
    await expect(saveExerciseMuscle(fakeClient({ error: denied }), "u1", "x", "")).rejects.toBe(denied)
  })
})

describe("syncExerciseMuscles", () => {
  test("the first time on a device, the browser's choices the account lacks are uploaded; the account wins", async () => {
    const client = fakeClient({ data: rows({ "sled push": "glutes", "battle ropes": "none" }), error: null }, { error: null })
    const storage = memoryStorage()
    const local = { "sled push": "quads", "turkish get-up": "abs" }

    const map = await syncExerciseMuscles(client, "u1", local, storage)

    expect(map).toEqual({ "sled push": "glutes", "battle ropes": "none", "turkish get-up": "abs" })
    const [, [method, payload, options]] = client.calls[1]
    expect(method).toBe("upsert")
    expect(payload).toEqual([{ user_id: "u1", exercise_name: "turkish get-up", muscle: "abs" }])
    expect(options).toEqual({ onConflict: "user_id,exercise_name", ignoreDuplicates: true })
    expect(storage.items[SYNCED_KEY]).toBe("u1")
    expect(browserCopyIsFromAccount(storage)).toBe(true)
  })

  test("nothing to upload: only the load, and the device is marked", async () => {
    const client = fakeClient({ data: rows({ "sled push": "quads" }), error: null })
    const storage = memoryStorage()
    expect(await syncExerciseMuscles(client, "u1", { "sled push": "abs" }, storage)).toEqual({ "sled push": "quads" })
    expect(client.calls).toHaveLength(1)
    expect(storage.items[SYNCED_KEY]).toBe("u1")
  })

  test("once the device is marked, the account's map is used as it is, with no upload", async () => {
    const client = fakeClient({ data: rows({ "sled push": "quads" }), error: null })
    const storage = memoryStorage({ [SYNCED_KEY]: "someone-else" })
    expect(await syncExerciseMuscles(client, "u2", { "turkish get-up": "abs" }, storage)).toEqual({ "sled push": "quads" })
    expect(client.calls).toHaveLength(1)
  })

  test("a device marked by another sync during this load still gets the upload and the merged map", async () => {
    const storage = memoryStorage()
    const client = fakeClient({ data: [], error: null }, { error: null })
    const from = client.from
    let first = true
    client.from = (table) => {
      const builder = from(table)
      if (!first) return builder
      first = false
      const then = builder.then
      // An earlier sync finishes (and marks the device) before this load answers.
      builder.then = (resolve) => (storage.setItem(SYNCED_KEY, "u1"), then(resolve))
      return builder
    }
    expect(await syncExerciseMuscles(client, "u1", { "yoke walk": "none" }, storage)).toEqual({ "yoke walk": "none" })
    expect(client.calls[1][1][1]).toEqual([{ user_id: "u1", exercise_name: "yoke walk", muscle: "none" }])
  })

  test("a failed load or upload throws and leaves the device unmarked", async () => {
    const storage = memoryStorage()
    const missing = { message: "does not exist" }
    await expect(syncExerciseMuscles(fakeClient({ data: null, error: missing }), "u1", { x: "abs" }, storage)).rejects.toBe(missing)
    const denied = { message: "denied" }
    await expect(syncExerciseMuscles(fakeClient({ data: [], error: null }, { error: denied }), "u1", { x: "abs" }, storage)).rejects.toBe(denied)
    expect(browserCopyIsFromAccount(storage)).toBe(false)
  })

  test("works without storage (nothing is marked, nothing crashes)", async () => {
    const throwing = { getItem: () => { throw new Error("blocked") }, setItem: () => { throw new Error("blocked") } }
    const client = fakeClient({ data: [], error: null }, { error: null })
    expect(await syncExerciseMuscles(client, "u1", { x: "abs" }, throwing)).toEqual({ x: "abs" })
    expect(await syncExerciseMuscles(fakeClient({ data: [], error: null }), "u1", {}, undefined)).toEqual({})
    expect(browserCopyIsFromAccount(throwing)).toBe(false)
  })
})

describe("missingFromAccount and withEdits", () => {
  test("only names the account lacks, sanitised", () => {
    expect(missingFromAccount({ a: "abs" }, { a: "quads", B: "calves", c: "neck" })).toEqual({ b: "calves" })
  })

  test("edits are applied on top; '' removes", () => {
    expect(withEdits({ a: "abs", b: "calves" }, { a: "", c: "none", "  D ": "back" })).toEqual({ b: "calves", c: "none", d: "back" })
    expect(withEdits({ a: "abs" }, undefined)).toEqual({ a: "abs" })
  })
})

describe("createSerialQueue", () => {
  test("runs tasks in order, one at a time, and goes on after a failure", async () => {
    const enqueue = createSerialQueue()
    const log = []
    let release
    const first = enqueue(() => new Promise((resolve) => (release = resolve)).then(() => log.push("first")))
    const second = enqueue(() => Promise.reject(new Error("boom")))
    const third = enqueue(() => log.push("third"))
    await Promise.resolve()
    expect(log).toEqual([])
    release()
    await first
    await expect(second).rejects.toThrow("boom")
    await third
    expect(log).toEqual(["first", "third"])
  })
})

test("the migration's muscle check lists exactly MUSCLE_CHOICES", () => {
  // npm test runs in my-react-app; the migrations are next to it.
  const sql = readFileSync(resolve(process.cwd(), "../supabase/migrations/20261211000000_exercise_muscles.sql"), "utf8")
  const list = sql.match(/muscle in \(([^)]*)\)/)[1]
  expect(list.split(",").map((s) => s.trim().replace(/'/g, ""))).toEqual(MUSCLE_CHOICES)
  expect(sql).toMatch(/unique \(user_id, exercise_name\)/)
  for (const action of ["select", "insert", "update", "delete"]) {
    expect(sql).toMatch(new RegExp(`on public\\.exercise_muscles for ${action} to authenticated`))
  }
})
