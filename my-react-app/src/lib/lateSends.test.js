// New workouts that reach the account after the lifter has deleted them, with the demo client as the server.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { supabase } from "../demo/demoSupabaseClient"
import { addPending, loadPending } from "./pendingWorkouts"
import { loadChanges, queueChange, resolveConflict, undoChange, versionOf } from "./pendingChanges"
import { sendQueue, writeChange } from "./workoutSync"
import { askAboutReturned, startDeletion, startSend } from "./lateSends"

const USER = "demo-user"
const ID = "00000000-0000-4000-8000-0000000000bb"
const storage = localStorage
const nativeSetItem = Storage.prototype.setItem

const version = (note, exercise = {}) => ({
  date: "2026-12-20",
  type: "push",
  exercises: [{ id: 1.5, name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 80, ...exercise }],
  note,
})
const A = version("A")
const B = version("B")
const WARMUP = version("warm-up", { sets: 0, reps: 5, warmupSets: 2 })

const table = () => supabase.from("workouts")
const rows = async () => (await table().select("*").eq("id", ID)).data
const put = (v) => table().insert({ id: ID, user_id: USER, ...v })

const LOST = { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }

// Requests that create a workout wait in `held` while `holding`: each is a function that lets one through, and with
// an answer given, that answer comes back instead of the real one. answers: for deletions, in order.
let held
let holding
let answers
beforeEach(async () => {
  storage.clear()
  await table().delete().eq("id", ID)
  held = []
  holding = true
  answers = []
  const from = supabase.from
  vi.spyOn(supabase, "from").mockImplementation((name) => {
    const query = from(name)
    const { upsert, delete: remove, then } = query
    query.upsert = (...args) => {
      upsert.apply(query, args)
      if (holding) {
        query.then = (resolve, reject) =>
          new Promise((arrive) => held.push((answer) => arrive(answer)))
            .then(async (answer) => {
              const real = await new Promise((...done) => then.apply(query, done))
              return answer ?? real
            })
            .then(resolve, reject)
      }
      return query
    }
    query.delete = (...args) => {
      const answer = answers.shift()
      remove.apply(query, args)
      if (answer) query.then = (resolve, reject) => Promise.resolve(answer).then(resolve, reject)
      return query
    }
    return query
  })
})
afterEach(() => vi.restoreAllMocks())

const send = () => sendQueue(supabase, storage, USER, { onRow: () => {}, onQueue: () => {} })
const remove = (base) => writeChange(supabase, storage, USER, { id: ID, base: versionOf(base), known: [], next: null })
const change = () => loadChanges(storage, USER)[0]
const notes = () => Object.keys(storage).filter((key) => /^fitness\.(send|deleted)\./.test(key))

// Two tabs send the waiting workout, the faster one's arrives and the lifter deletes it. Returns the slower tab.
async function deletedWhileOnItsWay(v = A) {
  const slow = send()
  await vi.waitFor(() => expect(held).toHaveLength(1))
  const fast = send()
  await vi.waitFor(() => expect(held).toHaveLength(2))
  held[1]()
  await fast
  await remove(v)
  expect(await rows()).toEqual([])
  return { slow } // a bare promise would be waited for
}

describe("the tab whose request comes late", () => {
  test("deletes the workout again", async () => {
    addPending(storage, USER, { id: ID, ...A })
    const { slow } = await deletedWhileOnItsWay()
    held[0]()
    await slow
    expect(await rows()).toEqual([])
    expect(change()).toBeUndefined()
    expect(loadPending(storage, USER)).toEqual([])
    expect(notes()).toEqual([])
  })

  test("also one with warm-ups, which waits among the changes", async () => {
    queueChange(storage, USER, { id: ID, from: null, next: WARMUP })
    expect(change()).toBeDefined()
    const { slow } = await deletedWhileOnItsWay(WARMUP)
    held[0]()
    await slow
    expect(await rows()).toEqual([])
    expect(notes()).toEqual([])
  })

  test("with the signal gone again the deletion waits, and can be taken back", async () => {
    addPending(storage, USER, { id: ID, ...A })
    const { slow } = await deletedWhileOnItsWay()
    answers = [LOST, LOST] // the second try is without the conditions
    held[0]()
    await expect(slow).rejects.toThrow("Failed to fetch")
    expect(change()).toMatchObject({ next: null, before: A })
    expect(await rows()).toHaveLength(1)
    undoChange(storage, USER, ID)
    holding = false
    await send()
    expect((await rows()).map(versionOf)).toEqual([A])
    expect(change()).toBeUndefined()
  })

  test("signed out by then, it leaves the deletion for the next time", async () => {
    addPending(storage, USER, { id: ID, ...A })
    const { slow } = await deletedWhileOnItsWay()
    const getSession = vi.spyOn(supabase.auth, "getSession").mockResolvedValue({ data: { session: { user: { id: "someone-else" } } }, error: null })
    held[0]()
    await expect(slow).rejects.toThrow(/přihlášení/)
    expect(await rows()).toHaveLength(1)
    expect(loadChanges(storage, "someone-else")).toEqual([])
    getSession.mockRestore()
    await send()
    expect(await rows()).toEqual([])
  })

  test("leaves a version from another device alone and asks", async () => {
    addPending(storage, USER, { id: ID, ...A })
    const { slow } = await deletedWhileOnItsWay()
    // Edited elsewhere between the late insert and the deletion.
    answers = [{ data: [], error: null, status: 200 }]
    vi.spyOn(storage.__proto__, "setItem").mockImplementation(function (key, value) {
      nativeSetItem.call(this, key, value)
      if (key.startsWith("fitness.pendingChanges.")) void table().update(B).eq("id", ID).then(() => {})
    })
    held[0]()
    await slow
    expect((await rows()).map(versionOf)).toEqual([B])
    expect(change().conflict.theirs).toMatchObject(B)
  })

  test("keeps the workout when nobody deleted it", async () => {
    addPending(storage, USER, { id: ID, ...A })
    const sent = send()
    await vi.waitFor(() => expect(held).toHaveLength(1))
    held[0]()
    await sent
    expect(await rows()).toHaveLength(1)
    expect(notes()).toEqual([])
  })

  test("keeps the workout when the deletion failed", async () => {
    addPending(storage, USER, { id: ID, ...A })
    const slow = send()
    await vi.waitFor(() => expect(held).toHaveLength(1))
    answers = [{ data: null, error: { message: "down", code: "XX000" }, status: 500 }]
    await expect(remove(A)).rejects.toThrow("down")
    held[0]()
    await slow
    expect(await rows()).toHaveLength(1)
  })

  test("keeps what the lifter decided after the deletion", async () => {
    addPending(storage, USER, { id: ID, ...A })
    const { slow } = await deletedWhileOnItsWay()
    queueChange(storage, USER, { id: ID, from: null, next: B, known: [null, A] })
    holding = false
    held[0]()
    await slow
    expect((await rows()).map(versionOf)).toEqual([B])
  })

  test("is no danger to the workout when the browser can't remember anything", async () => {
    addPending(storage, USER, { id: ID, ...A })
    vi.spyOn(storage.__proto__, "setItem").mockImplementation(function (key, value) {
      if (/^fitness\.(send|deleted)\./.test(key)) throw new DOMException("full", "QuotaExceededError")
      nativeSetItem.call(this, key, value)
    })
    const sent = send()
    await vi.waitFor(() => expect(held).toHaveLength(1))
    held[0]()
    await sent
    expect(await rows()).toHaveLength(1)
    expect(loadPending(storage, USER)).toEqual([])
  })
})

describe("when nobody hears the answer", () => {
  // Sent, the answer lost; sent again and deleted.
  async function lostThenDeleted() {
    addPending(storage, USER, { id: ID, ...A })
    const first = send()
    await vi.waitFor(() => expect(held).toHaveLength(1))
    held[0](LOST)
    await expect(first).rejects.toThrow("Failed to fetch")
    holding = false
    await send()
    await remove(A)
    expect(await rows()).toEqual([])
  }
  const load = async (askedAt = Date.now() + 1) => askAboutReturned(storage, USER, await rows(), askedAt)

  test("a workout that is back is asked about, and deleted or kept as the lifter says", async () => {
    for (const [keep, left] of [["mine", 0], ["theirs", 1]]) {
      await lostThenDeleted()
      expect(await load()).toBe(false)
      await put(A)
      expect(await load()).toBe(true)
      expect(change()).toMatchObject({ next: null, conflict: { returned: true, theirs: A } })
      await send() // nothing goes out before the answer
      expect(await rows()).toHaveLength(1)
      resolveConflict(storage, USER, ID, keep)
      await send()
      expect(await rows()).toHaveLength(left)
      expect(await load()).toBe(false)
      storage.clear()
      await table().delete().eq("id", ID)
      held = []
      holding = true
    }
  })

  test("another version was put there by somebody and stays", async () => {
    await lostThenDeleted()
    await put(B)
    expect(await load()).toBe(false)
  })

  test("a list asked for before the deletion says nothing", async () => {
    const before = Date.now() - 1
    await lostThenDeleted()
    await put(A)
    expect(await load(before)).toBe(false)
  })

  test("another user isn't asked, and a day later nobody is", async () => {
    await lostThenDeleted()
    await put(A)
    expect(askAboutReturned(storage, "someone-else", await rows(), Date.now() + 1)).toBe(false)
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 25 * 3600_000)
    expect(await load()).toBe(false)
    expect(notes().filter((key) => key.includes("deleted"))).toEqual([])
  })
})

test("many lost attempts leave one note, without the text of the workout", () => {
  for (let i = 0; i < 5; i++) startSend(storage, USER, ID, version("secret")).lost()
  expect(notes()).toHaveLength(1)
  startSend(storage, USER, ID, B).lost()
  expect(notes()).toHaveLength(2)
  expect(JSON.stringify({ ...storage })).not.toContain("secret")
})

test("deleting a workout with nothing on its way notes nothing", () => {
  startDeletion(storage, USER, ID).done()
  expect(notes()).toEqual([])
})
