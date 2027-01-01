// src/lib/workoutSync.js
// Writes workouts to the account without overwriting a version the lifter hasn't seen, and
// sends the queues of new workouts and of changes.
import { isNetworkError, isRefusal, loadPending, markPendingSending, markRefused, pendingRow, removePending } from "./pendingWorkouts"
import {
  isNewWorkout,
  loadChanges,
  markChangeRefused,
  markConflict,
  markSending,
  mayReplace,
  sameVersion,
  settleChange,
  versionOf,
} from "./pendingChanges"
import { startDeletion, startSend, takeBack } from "./lateSends"
import { requireSession } from "./session"
import { t } from "./i18n.js"

// Conditions travel in the address. Servers commonly refuse one over 8 kB.
const MAX_CONDITIONS = 6000
const ATTEMPTS = 3

async function answer(query) {
  const { data, error, status } = await query
  if (!error) return data
  // PostgREST's errors have a code. One without came from something in front of it.
  const foreign = Boolean(status) && !error.code
  const page = foreign && (!error.message || /<\/?[a-z!]/i.test(error.message))
  const message = page ? t("server vrátil chybu {status}, požadavek nejspíš cestou něco zablokovalo", { status }) : error.message
  throw Object.assign(new Error(message || t("neznámá chyba")), { status, foreign })
}

// The write may have been stopped for the text in its address: by a firewall that takes a note
// for an attack, or by a limit on the length. A firewall's answer usually has no CORS headers,
// and then the browser reports it exactly like a lost connection.
const mayBeBlocked = (err) =>
  err.foreign ? err.status < 500 && ![401, 408, 429].includes(err.status) : isNetworkError(err) && globalThis.navigator?.onLine !== false

// The table has no version column, so a write names the version it replaces: the database
// compares and writes in one step. `exact` is false when they don't all fit in the address.
// plain: without what the lifter has typed.
function conditionsFor(version, { plain = false } = {}) {
  let left = MAX_CONDITIONS
  let exact = !plain
  const conditions = []
  for (const column of plain ? ["date", "type"] : ["date", "type", "exercises", "note"]) {
    const value = version[column]
    const text = value !== null && typeof value === "object" ? JSON.stringify(value) : value
    left -= encodeURIComponent(text ?? "").length
    if (left >= 0) conditions.push([column, text])
    else exact = false
  }
  return { conditions, exact }
}

const matching = (query, conditions) =>
  conditions.reduce((q, [column, value]) => (value === null ? q.is(column, null) : q.eq(column, value)), query)

// Applies a change (pendingChanges.js) to the account. Returns { row } with what is there now
// (null once deleted) or { conflict: { theirs } } when the account has another version, and
// nothing is written. Throws when it can't tell; err.status is the server's answer, if any.
// inserted: the workout wasn't there and this request created it.
export async function applyChange(supabase, userId, change) {
  const { id, next } = change
  const table = () => supabase.from("workouts")
  const mine = (query) => query.eq("id", id).eq("user_id", userId)

  let plain = false
  // Returns the written rows; none means that `expected` isn't what is there.
  const write = (expected) => {
    if (!expected) return answer(table().upsert({ id, user_id: userId, ...next }, { onConflict: "id", ignoreDuplicates: true }).select())
    const query = mine(next ? table().update(next) : table().delete())
    return answer(matching(query, conditionsFor(expected, { plain }).conditions).select())
  }

  const read = () => {
    const query = mine(table().select("*")).maybeSingle()
    // Right after a failed write there's no point in supabase-js trying again for seconds.
    return answer(plain ? (query.retry?.(false) ?? query) : query)
  }

  // Usually the account has the version the change was made on, and one request is enough.
  let expected = change.base
  // A deletion of what was never sent (the version before leaves one) has nothing to write.
  let look =
    (change.base === null && next === null) ||
    change.known.some((v) => !sameVersion(v, change.base)) ||
    (expected !== null && !conditionsFor(expected).exact)
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (look) {
      const row = await read()
      // Signed out meanwhile, the server shows no rows; that doesn't mean the workout is gone.
      if (!row) await requireSession(supabase, userId)
      if (sameVersion(versionOf(row), next)) return { row: row ?? null }
      // Gone already is what a deletion wants; a version nobody has seen isn't to be replaced.
      if (!mayReplace(change, versionOf(row))) return { conflict: { theirs: row ?? null } }
      expected = versionOf(row)
    }
    let written
    try {
      written = await write(expected)
    } catch (err) {
      if (plain || !expected || !mayBeBlocked(err)) throw err
      // Then compare first and write right after. With no connection the reading fails as well.
      plain = true
    }
    if (written?.length) return { row: next ? written[0] : null, ...(!expected && { inserted: true }) }
    look = true
  }
  throw new Error(t("trénink se v účtu nepovedlo změnit, zkus to za chvíli"))
}

// applyChange, which also remembers new workouts on their way and deletions made meanwhile (lateSends.js). Returns
// broughtBack: true when the request came after the lifter had deleted the workout and created it again; give the
// row to takeBack() then.
export async function writeChange(supabase, storage, userId, change) {
  if (!change.next) {
    const deletion = startDeletion(storage, userId, change.id)
    try {
      const result = await applyChange(supabase, userId, change)
      if (result.conflict) deletion.failed()
      else deletion.done()
      return result
    } catch (err) {
      // Without an answer it may have been deleted.
      if (!isNetworkError(err)) deletion.failed()
      throw err
    }
  }
  // Only over a version in the account: it can't create a workout.
  if (!mayReplace(change, null)) return applyChange(supabase, userId, change)
  return sending(storage, userId, change.id, change.next, () => applyChange(supabase, userId, change))
}

// Runs request(), which may create the workout and returns { row, inserted }.
async function sending(storage, userId, id, version, request) {
  const send = startSend(storage, userId, id, version)
  let result
  try {
    result = await request()
  } catch (err) {
    // Anything but a refusal may still have arrived, or arrive later.
    if (isRefusal(err.status)) send.answered()
    else send.lost()
    throw err
  }
  const broughtBack = Boolean(result.inserted) && (await send.broughtBack())
  send.answered()
  return broughtBack ? { ...result, broughtBack } : result
}

const oldestFirst = (a, b) => (a.queuedAt || "").localeCompare(b.queuedAt || "")

// Sends everything that waits: new workouts first, then changes, each oldest first. A workout
// the server refuses or that has another version in the account is marked and the rest go on;
// any other failure is thrown and leaves the rest for the next time.
// onRow(id, row): the account now has this (null: nothing). onQueue(): the queue has changed.
export async function sendQueue(supabase, storage, userId, { onRow, onQueue }) {
  // What was tried in this run, so a refusal doesn't go round and round.
  const done = new Set()
  const nameOf = (id, version) => JSON.stringify([id, versionOf(version)])

  for (;;) {
    // Also between two workouts: the lifter may have signed out, and another one in.
    await requireSession(supabase, userId)
    // Read again each time: the queue may have changed, here or in another tab.
    const added = loadPending(storage, userId).reverse().sort(oldestFirst).find((w) => !done.has(nameOf(w.id, w)))
    const changes = loadChanges(storage, userId)
      .sort(oldestFirst)
      .filter((c) => !c.conflict && !done.has(nameOf(c.id, c.next)))
    // Some new workouts wait among the changes; those keep their place in the order.
    const fresh = changes.find(isNewWorkout)
    if (added && !(fresh && oldestFirst(fresh, added) < 0)) {
      done.add(nameOf(added.id, added))
      markPendingSending(storage, userId, added.id)
      onQueue()
      await sendNew(added)
      continue
    }
    const change = fresh ?? changes[0]
    if (!change) return
    done.add(nameOf(change.id, change.next))
    markSending(storage, userId, change.id, change.next)
    onQueue()
    await sendChange(change)
  }

  async function sendNew(item) {
    let result
    try {
      result = await sending(storage, userId, item.id, item, async () => {
        const rows = await answer(
          supabase
            .from("workouts")
            .upsert({ ...pendingRow(item), user_id: userId }, { onConflict: "id", ignoreDuplicates: true })
            .select(),
        )
        if (rows?.length) return { row: rows[0], inserted: true }
        // A duplicate gives no row back: it arrived earlier, and may have been edited since.
        return { row: await answer(supabase.from("workouts").select("*").eq("id", item.id).eq("user_id", userId).maybeSingle()) }
      })
    } catch (err) {
      if (!isRefusal(err.status)) throw err
      await requireSession(supabase, userId)
      markRefused(storage, userId, item.id, err.message)
      return onQueue()
    }
    // If it was edited or deleted while on its way, that is a change by now and goes out next.
    removePending(storage, userId, item.id)
    if (result.broughtBack) takeBack(storage, userId, result.row)
    onRow(item.id, result.row)
    onQueue()
  }

  async function sendChange(change) {
    try {
      const result = await writeChange(supabase, storage, userId, change)
      if (result.conflict) {
        markConflict(storage, userId, change.id, result.conflict.theirs)
      } else {
        settleChange(storage, userId, change.id, result.row)
        if (result.broughtBack) takeBack(storage, userId, result.row)
        onRow(change.id, result.row)
      }
    } catch (err) {
      if (!isRefusal(err.status)) throw err
      await requireSession(supabase, userId)
      markChangeRefused(storage, userId, change.id, change.next, err.message)
    }
    onQueue()
  }
}
