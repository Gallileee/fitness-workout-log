// Sending queued workouts and changes, against the in-memory demo client as the server.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { supabase } from "../demo/demoSupabaseClient"
import { addPending, loadPending } from "./pendingWorkouts"
import { loadChanges, queueChange, readQueue, resolveConflict, undoChange, versionOf, withQueue } from "./pendingChanges"
import { applyChange, sendQueue } from "./workoutSync"

const USER = "demo-user"
const ID = "00000000-0000-4000-8000-0000000000aa"
const storage = localStorage

const version = (note, weight = 80) => ({
  date: "2026-12-20",
  type: "push",
  exercises: [{ id: 1.5, name: "Bench Press (Barbell)", sets: 4, reps: 6, weight }],
  note,
})
const A = version("A")
const B = version("B")
const C = version("C")

const table = () => supabase.from("workouts")
const server = {
  put: async (v, id = ID) => {
    await table().delete().eq("id", id)
    if (v) await table().insert({ id, user_id: USER, ...v })
  },
  get: async (id = ID) => versionOf((await table().select("*").eq("id", id)).data[0]),
}

// Wraps every request that writes: before(kind) runs first, after(kind) once it is done. Either
// may return an answer to give instead ({ error }).
function intercept({ before = () => {}, after = () => {} }) {
  const from = supabase.from
  vi.spyOn(supabase, "from").mockImplementation((name) => {
    const real = from(name)
    let kind = "select"
    const proxy = new Proxy(real, {
      get(target, method) {
        if (method === "then") {
          return (resolve, reject) =>
            (async () => (await before(kind)) ?? ((answer) => Promise.resolve(after(kind)).then((r) => r ?? answer))(await target))().then(resolve, reject)
        }
        if (!(method in target)) return undefined
        return (...args) => {
          if (["insert", "update", "upsert", "delete"].includes(method)) kind = method
          target[method](...args)
          return proxy
        }
      },
    })
    return proxy
  })
}

const LOST = { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }
const REFUSED = { data: null, error: { message: "check constraint", code: "23514" }, status: 400 }
const isWrite = (kind) => kind !== "select"

const send = (options) => sendQueue(supabase, storage, USER, { onRow: () => {}, onQueue: () => {}, ...options })
const edit = (from, next, options) => queueChange(storage, USER, { id: ID, from, next, ...options })
const change = () => loadChanges(storage, USER)[0]
const isEmpty = () => storage.getItem("fitness.pendingChanges.demo-user") === null && storage.getItem("fitness.pendingWorkouts.demo-user") === null

beforeEach(async () => {
  storage.clear()
  await server.put(A)
})

describe("an edit made with no connection", () => {
  test("is written once and leaves nothing behind", async () => {
    edit(A, B)
    const onRow = vi.fn()
    await send({ onRow })
    expect(await server.get()).toEqual(B)
    expect(onRow).toHaveBeenCalledWith(ID, expect.objectContaining({ note: "B", user_id: USER }))
    expect(isEmpty()).toBe(true)
  })

  test("needs one request when nothing changed in the account", async () => {
    edit(A, B)
    const from = vi.spyOn(supabase, "from")
    await send()
    expect(from).toHaveBeenCalledTimes(1)
  })

  test("several edits are one change against the first version; back to it means nothing to send", async () => {
    edit(A, B)
    edit(B, C)
    expect(loadChanges(storage, USER)).toHaveLength(1)
    expect(change()).toMatchObject({ base: A, next: C })
    edit(C, A)
    expect(isEmpty()).toBe(true)
  })

  test("the order of the keys and a missing note make no other version", async () => {
    const [ex] = A.exercises
    await server.put({ ...A, note: null, exercises: [{ weight: ex.weight, reps: ex.reps, sets: ex.sets, name: ex.name, id: ex.id }] })
    edit({ ...A, note: "" }, B)
    await send()
    expect(await server.get()).toEqual(B)
  })

  test.each([
    ["the note", { note: "elsewhere" }],
    ["the date", { date: "2026-12-19" }],
    ["the type", { type: "legs" }],
    ["one weight", { exercises: version("A", 82.5).exercises }],
  ])("a change of %s elsewhere is kept and asked about", async (_what, theirs) => {
    await server.put({ ...A, ...theirs })
    edit(A, B)
    await send()
    expect(await server.get()).toEqual({ ...A, ...theirs })
    expect(change().conflict.theirs).toMatchObject(theirs)
    // Not sent again until there's a decision.
    const from = vi.spyOn(supabase, "from")
    await send()
    expect(from).not.toHaveBeenCalled()
  })

  test("a change elsewhere that arrives just before the write isn't overwritten either", async () => {
    edit(A, B)
    let once = true
    intercept({
      before: async (kind) => {
        if (!isWrite(kind) || !once) return
        once = false
        await server.put(C)
      },
    })
    await send()
    expect(await server.get()).toEqual(C)
    expect(change().conflict.theirs).toMatchObject(C)
  })

  test("the same edit made elsewhere is no conflict", async () => {
    await server.put(B)
    edit(A, B)
    await send()
    expect(isEmpty()).toBe(true)
  })

  test("a workout too long for the address is compared first", async () => {
    const long = { ...A, exercises: Array.from({ length: 50 }, (_, i) => ({ ...A.exercises[0], id: i, name: `Příliš dlouhý název ${i} ${"ž".repeat(40)}` })) }
    await server.put({ ...long, note: "elsewhere" })
    edit(long, B)
    await send()
    expect(change().conflict.theirs.note).toBe("elsewhere")
    resolveConflict(storage, USER, ID, "theirs")

    edit({ ...long, note: "elsewhere" }, B)
    await send()
    expect(await server.get()).toEqual(B)
  })
})

describe("deciding a conflict", () => {
  async function conflicted(theirs, next = B) {
    await server.put(theirs)
    edit(A, next)
    await send()
    expect(change().conflict).toBeTruthy()
  }

  test("mine replaces the version that was shown", async () => {
    await conflicted(C)
    resolveConflict(storage, USER, ID, "mine")
    await send()
    expect(await server.get()).toEqual(B)
    expect(isEmpty()).toBe(true)
  })

  test("mine asks again when the account has yet another version", async () => {
    await conflicted(C)
    await server.put(version("D"))
    resolveConflict(storage, USER, ID, "mine")
    await send()
    expect((await server.get()).note).toBe("D")
    expect(change().conflict.theirs.note).toBe("D")
  })

  test("theirs drops the change", async () => {
    await conflicted(C)
    resolveConflict(storage, USER, ID, "theirs")
    expect(isEmpty()).toBe(true)
    expect(await server.get()).toEqual(C)
  })

  test("a workout deleted elsewhere is put back only on request", async () => {
    await conflicted(null)
    expect(change().conflict.theirs).toBeNull()
    expect(await server.get()).toBeNull()
    resolveConflict(storage, USER, ID, "mine")
    await send()
    expect(await server.get()).toEqual(B)
  })

  test("another edit waits for the decision", async () => {
    await conflicted(C)
    expect(edit(B, version("E"))).toBe("conflict")
    expect(change().next).toEqual(B)
  })
})

describe("a deletion made with no connection", () => {
  test("deletes, also when an edit was waiting", async () => {
    edit(A, B)
    edit(B, null)
    await send()
    expect(await server.get()).toBeNull()
    expect(isEmpty()).toBe(true)
  })

  test("doesn't delete a version changed elsewhere until told to", async () => {
    await server.put(C)
    edit(A, null)
    await send()
    expect(await server.get()).toEqual(C)
    resolveConflict(storage, USER, ID, "mine")
    await send()
    expect(await server.get()).toBeNull()
  })

  test("is done when the workout is already gone", async () => {
    await server.put(null)
    edit(A, null)
    await send()
    expect(isEmpty()).toBe(true)
  })

  test("taken back, the earlier edit is waiting again", () => {
    edit(A, B)
    edit(B, null)
    undoChange(storage, USER, ID)
    expect(change()).toMatchObject({ base: A, next: B })
  })

  test("taken back after it may have arrived, the workout is put back", async () => {
    edit(A, null)
    intercept({ after: () => LOST })
    await expect(send()).rejects.toThrow("Failed to fetch")
    vi.restoreAllMocks()
    expect(await server.get()).toBeNull()
    undoChange(storage, USER, ID)
    await send()
    expect(await server.get()).toEqual(A)
    expect(isEmpty()).toBe(true)
  })
})

describe("an answer that got lost", () => {
  test("isn't a conflict with itself, not even after another edit", async () => {
    edit(A, B)
    intercept({ after: () => LOST })
    await expect(send()).rejects.toThrow("Failed to fetch")
    vi.restoreAllMocks()
    expect(await server.get()).toEqual(B)
    edit(B, C)
    await send()
    expect(await server.get()).toEqual(C)
    expect(isEmpty()).toBe(true)
  })

  test("is found out at once when the server can be reached again", async () => {
    edit(A, B)
    intercept({ after: (kind) => (isWrite(kind) ? LOST : undefined) })
    await send()
    expect(await server.get()).toEqual(B)
    expect(isEmpty()).toBe(true)
  })

  test("the first attempt outside the queue counts too", async () => {
    await server.put(B)
    edit(A, B, { tried: true })
    edit(B, C)
    await send()
    expect(await server.get()).toEqual(C)
  })
})

describe("a change made while the last one is being sent", () => {
  test.each([
    ["an edit", C],
    ["a deletion", null],
  ])("%s goes out next", async (_name, next) => {
    edit(A, B)
    let once = true
    intercept({
      before: (kind) => {
        if (isWrite(kind) && once) {
          once = false
          edit(B, next)
        }
      },
    })
    await send()
    expect(await server.get()).toEqual(next)
    expect(isEmpty()).toBe(true)
  })

  test("a deletion taken back in time to be undone", async () => {
    edit(A, null)
    let once = true
    intercept({
      after: (kind) => {
        if (kind === "delete" && once) {
          once = false
          undoChange(storage, USER, ID)
        }
      },
    })
    await send()
    expect(await server.get()).toEqual(A)
    expect(isEmpty()).toBe(true)
  })
})

describe("a new workout still in its queue", () => {
  const NEW = "00000000-0000-4000-8000-0000000000bb"
  const item = { id: NEW, ...A }
  const changeNew = (from, next) => queueChange(storage, USER, { id: NEW, from, next })

  test("never sent: an edit changes it in place, a deletion removes it", async () => {
    addPending(storage, USER, item, { unsent: true })
    addPending(storage, USER, { ...item, id: "later" }, { unsent: true })
    changeNew(A, B)
    expect(loadPending(storage, USER).map((w) => w.id)).toEqual(["later", NEW])
    expect(loadChanges(storage, USER)).toEqual([])
    changeNew(B, null)
    expect(loadPending(storage, USER).map((w) => w.id)).toEqual(["later"])
    expect(loadChanges(storage, USER)).toEqual([])
  })

  test.each([
    ["edited", B],
    ["deleted", null],
  ])("maybe sent and arrived, then %s", async (_name, next) => {
    addPending(storage, USER, item)
    await server.put(A, NEW)
    changeNew(A, next)
    await send()
    expect(await server.get(NEW)).toEqual(next)
    expect(isEmpty()).toBe(true)
  })

  test.each([
    ["edited", B],
    ["deleted", null],
  ])("maybe sent but never arrived, then %s", async (_name, next) => {
    addPending(storage, USER, item)
    changeNew(A, next)
    await send()
    expect(await server.get(NEW)).toEqual(next)
    expect(isEmpty()).toBe(true)
    await server.put(null, NEW)
  })

  test.each([
    ["edited", B],
    ["deleted", null],
  ])("%s while it is on its way", async (_name, next) => {
    addPending(storage, USER, item, { unsent: true })
    let once = true
    intercept({
      before: (kind) => {
        if (kind === "upsert" && once) {
          once = false
          changeNew(A, next)
        }
      },
    })
    await send()
    expect(await server.get(NEW)).toEqual(next)
    expect(isEmpty()).toBe(true)
    await server.put(null, NEW)
  })

  test("arrived earlier and changed elsewhere since: an edit made during the second send asks", async () => {
    addPending(storage, USER, item)
    await server.put(C, NEW)
    let once = true
    intercept({
      before: (kind) => {
        if (kind === "upsert" && once) {
          once = false
          changeNew(A, B)
        }
      },
    })
    await send()
    expect(await server.get(NEW)).toEqual(C)
    expect(loadChanges(storage, USER)[0].conflict.theirs).toMatchObject(C)
    await server.put(null, NEW)
  })

  test("goes out before changes, however old they are", async () => {
    queueChange(storage, USER, { id: ID, from: A, next: B }, { at: "2026-01-01T00:00:00Z" })
    addPending(storage, USER, item, { unsent: true })
    const order = []
    await send({ onRow: (id) => order.push(id) })
    expect(order).toEqual([NEW, ID])
    await server.put(null, NEW)
  })
})

// The version of the app before warm-ups takes them out of `pendingWorkouts`, and drops a workout with nothing else.
describe("a new workout with warm-ups", () => {
  const ids = ["00000000-0000-4000-8000-0000000000c1", "00000000-0000-4000-8000-0000000000c2", "00000000-0000-4000-8000-0000000000c3"]
  const warm = (note) => ({ ...version(note), exercises: [{ id: 7, name: "Squat", sets: 0, warmupSets: 2, reps: 5, weight: 40 }] })
  const add = (id, next, at, options) => queueChange(storage, USER, { id, from: null, next, ...options }, { at })
  const listed = () => withQueue([], readQueue(storage, USER), USER)

  afterEach(async () => {
    for (const id of ids) await server.put(null, id)
  })

  test("waits as a change from nothing, looks like any new workout, and arrives whole", async () => {
    expect(add(ids[0], warm("W"), "2026-12-29T10:00:00Z")).toBe("")
    expect(loadPending(storage, USER)).toEqual([])
    expect(loadChanges(storage, USER)).toMatchObject([{ base: null, known: [null], next: warm("W") }])
    expect(listed()).toMatchObject([{ id: ids[0], pending: true, note: "W" }])
    await send()
    expect(await server.get(ids[0])).toEqual(warm("W"))
    expect(isEmpty()).toBe(true)
  })

  test("deleted by the version before, sent by this one: no empty workout in the account", async () => {
    add(ids[0], warm("W"), "2026-12-29T10:00:00Z")
    // The version before turns the change into a deletion of what was never sent.
    const key = `fitness.pendingChanges.${USER}`
    const stored = JSON.stringify(JSON.parse(storage.getItem(key)), (name, value) => (name === "next" ? null : value))
    expect(stored).not.toBe(storage.getItem(key))
    storage.setItem(key, stored)
    await send()
    expect(await server.get(ids[0])).toBeNull()
    expect(isEmpty()).toBe(true)
  })

  test("both queues go out oldest first and are listed newest first", async () => {
    add(ids[0], warm("1"), "2026-12-29T10:00:00Z")
    addPending(storage, USER, { id: ids[1], ...version("2") }, { at: "2026-12-29T11:00:00Z", unsent: true })
    add(ids[2], warm("3"), "2026-12-29T12:00:00Z")
    expect(listed().map((w) => w.note)).toEqual(["3", "2", "1"])
    const order = []
    await send({ onRow: (id) => order.push(id) })
    expect(order).toEqual(ids)
  })

  test("moves between the queues when an edit adds or removes them, and a deletion leaves nothing", () => {
    addPending(storage, USER, { id: ids[0], ...A }, { at: "2026-12-29T10:00:00Z", unsent: true })
    const edited = (from, next) => queueChange(storage, USER, { id: ids[0], from, next })
    edited(A, warm("W"))
    expect(loadPending(storage, USER)).toEqual([])
    expect(change()).toMatchObject({ next: warm("W"), queuedAt: "2026-12-29T10:00:00Z" })
    edited(warm("W"), B)
    expect(loadChanges(storage, USER)).toEqual([])
    expect(loadPending(storage, USER)).toMatchObject([{ note: "B", unsent: true, queuedAt: "2026-12-29T10:00:00Z" }])
    edited(B, warm("X"))
    edited(warm("X"), null)
    expect(isEmpty()).toBe(true)
  })

  test("refused: it keeps the reason and can be thrown away", async () => {
    add(ids[0], warm("W"), "2026-12-29T10:00:00Z")
    intercept({ before: (kind) => (isWrite(kind) ? REFUSED : undefined) })
    await send()
    expect(listed()).toMatchObject([{ pending: true, refusal: "check constraint" }])
    queueChange(storage, USER, { id: ids[0], from: warm("W"), next: null })
    expect(isEmpty()).toBe(true)
  })

  test("sent once without an answer, it isn't written twice", async () => {
    await server.put(warm("W"), ids[0])
    add(ids[0], warm("W"), "2026-12-29T10:00:00Z", { tried: true })
    await send()
    expect(await server.get(ids[0])).toEqual(warm("W"))
    expect(isEmpty()).toBe(true)
  })
})

describe("a refusal", () => {
  test("is kept with its reason, lets the rest through, and can be edited or thrown away", async () => {
    const other = "00000000-0000-4000-8000-0000000000cc"
    await server.put(A, other)
    edit(A, version("too heavy"))
    queueChange(storage, USER, { id: other, from: A, next: B })
    let first = true
    intercept({
      before: (kind) => {
        if (!isWrite(kind) || !first) return
        first = false
        return REFUSED
      },
    })
    await send()
    vi.restoreAllMocks()
    expect(await server.get(other)).toEqual(B)
    expect(loadChanges(storage, USER)).toHaveLength(1)
    expect(change()).toMatchObject({ refusal: "check constraint", known: [] })

    edit(version("too heavy"), C)
    expect(change()).not.toHaveProperty("refusal")
    undoChange(storage, USER, ID)
    expect(isEmpty()).toBe(true)
    await server.put(null, other)
  })

  test("of a version changed since isn't blamed on the new one, which goes out next", async () => {
    edit(A, B)
    let first = true
    intercept({
      before: (kind) => {
        if (!isWrite(kind) || !first) return
        first = false
        edit(B, C)
        return REFUSED
      },
    })
    await send()
    expect(await server.get()).toEqual(C)
    expect(isEmpty()).toBe(true)
  })

  test("other failures stop the run and aren't blamed on the workout", async () => {
    edit(A, B)
    intercept({ before: () => ({ data: null, error: { message: "boom" }, status: 500 }) })
    await expect(send()).rejects.toThrow("boom")
    expect(change()).not.toHaveProperty("refusal")
  })
})

describe("two tabs", () => {
  test("an edit from a form opened before the other tab's edit asks", async () => {
    edit(A, B) // the other tab
    edit(A, C) // this one still showed A
    expect(change().conflict).toEqual({ theirs: B, local: true })
    resolveConflict(storage, USER, ID, "theirs")
    expect(change()).toMatchObject({ next: B })
    edit(A, C)
    resolveConflict(storage, USER, ID, "mine")
    await send()
    expect(await server.get()).toEqual(C)
  })

  test("both sending at once write it once", async () => {
    edit(A, B)
    await Promise.all([send(), send()])
    expect(await server.get()).toEqual(B)
    expect(isEmpty()).toBe(true)
  })
})

describe("another user", () => {
  test("signing out in the middle stops the sending, with nothing marked wrong", async () => {
    edit(A, B)
    const getSession = supabase.auth.getSession
    let signedIn = true
    vi.spyOn(supabase.auth, "getSession").mockImplementation(() =>
      signedIn ? getSession() : Promise.resolve({ data: { session: { user: { id: "someone-else" } } }, error: null }),
    )
    // Without the session the server shows and changes no rows.
    intercept({
      before: () => {
        signedIn = false
        return { data: null, error: null, status: 200 }
      },
    })
    await expect(send()).rejects.toThrow(/přihlášení/)
    expect(change()).not.toHaveProperty("conflict")
    expect(change()).toMatchObject({ base: A, next: B })
  })

  test("has a queue of their own", () => {
    edit(A, B)
    expect(readQueue(storage, "someone-else")).toMatchObject({ added: [], changes: [] })
    expect(withQueue([{ id: 1, user_id: "someone-else" }], readQueue(storage, USER), "someone-else")).toEqual([{ id: 1, user_id: "someone-else" }])
  })
})

describe("a write whose conditions are blocked on the way", () => {
  const PAGE = "<!DOCTYPE html><title>Attention Required!</title>"
  const html = (status) => ({ data: null, error: { message: PAGE }, status })

  // Answers writes that carry the note or the exercises in the address, like a firewall in front of the server.
  function firewall(reply) {
    const from = supabase.from
    const addresses = []
    vi.spyOn(supabase, "from").mockImplementation((name) => {
      const real = from(name)
      const columns = []
      let writes = false
      const proxy = new Proxy(real, {
        get(target, method) {
          if (method === "then") {
            if (writes) addresses.push(columns.join())
            if (writes && columns.some((c) => ["note", "exercises"].includes(c))) return (resolve) => resolve(reply)
            return target.then.bind(target)
          }
          if (!(method in target)) return undefined
          return (...args) => {
            if (method === "eq" || method === "is") columns.push(args[0])
            if (["update", "delete"].includes(method)) writes = true
            target[method](...args)
            return proxy
          }
        },
      })
      return proxy
    })
    return addresses
  }

  test.each([
    ["403 with a page", html(403)],
    ["414 with no body", { data: null, error: { message: "" }, status: 414 }],
    ["200 with a page", html(200)],
    ["an answer the browser won't show (no CORS headers)", LOST],
  ])("%s: the workout is compared first instead", async (_name, reply) => {
    edit(A, B)
    const addresses = firewall(reply)
    await send()
    expect(await server.get()).toEqual(B)
    expect(addresses).toEqual(["id,user_id,date,type,exercises,note", "id,user_id,date,type"])
    expect(isEmpty()).toBe(true)
  })

  test("a deletion gets through too", async () => {
    edit(A, null)
    firewall(html(403))
    await send()
    expect(await server.get()).toBeNull()
  })

  test("a version from elsewhere is still not overwritten", async () => {
    await server.put(C)
    edit(A, B)
    firewall(html(403))
    await send()
    expect(await server.get()).toEqual(C)
    expect(change().conflict.theirs).toMatchObject(C)
  })

  test("blocked for what is being saved: refused with a sentence, not with the page", async () => {
    edit(A, B)
    intercept({ before: (kind) => (isWrite(kind) ? html(403) : undefined) })
    await send()
    expect(change().refusal).toMatch(/403/)
    expect(change().refusal).not.toContain("<")
  })

  test("PostgREST's own refusal isn't tried another way", async () => {
    edit(A, B)
    const kinds = []
    intercept({ before: (kind) => (kinds.push(kind), isWrite(kind) ? REFUSED : undefined) })
    await send()
    expect(kinds).toEqual(["update"])
  })
})

test("applyChange gives up on a row that can't be written, without claiming a conflict", async () => {
  intercept({ before: (kind) => (kind === "update" ? { data: [], error: null, status: 200 } : undefined) })
  await expect(applyChange(supabase, USER, { id: ID, base: A, known: [], next: B })).rejects.toThrow(/nepovedlo/)
})
