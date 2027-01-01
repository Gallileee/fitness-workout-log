// src/lib/lateSends.js
// A request with a new workout can reach the account long after another tab sent the same workout and the lifter
// deleted it. To the database it is then simply a new workout, and the deleted one is back. So the browser
// (localStorage) remembers, under a key for each:
//
//   fitness.send.<user>.<id>.<send>   { at, print, lost? }    a new workout on its way, or sent without an answer (lost)
//   fitness.deleted.<user>.<id>       { at, prints, gone? }   one deleted while such a request was still out;
//                                                             gone: when the account said it isn't there
//
// The tab whose request brought a workout back learns that from the answer and deletes it again. When that tab is
// closed by then, the next load finds the workout, and the lifter is asked: another device may have put it back on
// purpose. Separate keys, because two tabs writing into one list would overwrite each other. Only prints of the
// versions are kept, no text, as they outlive signing out. Without a storage nothing is remembered and nothing stops.
import { fingerprint, loadChanges, queueChange } from "./pendingChanges"

// Later than this no request arrives any more.
const KEEP_MS = 24 * 3600_000
// What another tab wrote can be seen here a moment later (otherTabs.js).
const SETTLE_MS = 150
// Nobody sees a workout arrive and deletes it, with a confirmation, in less.
const TOO_QUICK_MS = 1000

const sendPrefix = (userId, id) => `fitness.send.${userId}.${id}.`
const deletedPrefix = (userId) => `fitness.deleted.${userId}.`

// 53 bits of the version (cyrb53). Two versions with the same print would only cost a needless question.
function printOf(version) {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (const char of fingerprint(version)) {
    const code = char.codePointAt(0)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

function read(storage, key) {
  try {
    const value = JSON.parse(storage?.getItem(key) ?? "null")
    return value && typeof value === "object" && Date.now() - value.at < KEEP_MS ? value : null
  } catch {
    return null
  }
}

function write(storage, key, value) {
  try {
    if (value) storage?.setItem(key, JSON.stringify(value))
    else storage?.removeItem(key)
  } catch {
    // Full or blocked. The workout itself matters more than this note about it.
  }
}

// [key, value] of everything under a prefix; what is too old or damaged goes away.
function under(storage, prefix) {
  try {
    const keys = Array.from({ length: storage?.length ?? 0 }, (_, i) => storage.key(i)).filter((key) => key?.startsWith(prefix))
    return keys.flatMap((key) => {
      const value = read(storage, key)
      if (!value) write(storage, key, null)
      return value ? [[key, value]] : []
    })
  } catch {
    return []
  }
}

let sends = 0

// Call right before a request that may create the workout. Returns { answered, lost, broughtBack }: call one of the
// first two when it ends. broughtBack(): whether the lifter deleted the workout while the request was on its way.
export function startSend(storage, userId, id, version) {
  const at = Date.now()
  const key = `${sendPrefix(userId, id)}${at.toString(36)}-${++sends}-${Math.random().toString(36).slice(2)}`
  const print = printOf(version)
  const deletedKey = deletedPrefix(userId) + id
  // Sent after a deletion, it is meant to be there again.
  write(storage, deletedKey, null)
  write(storage, key, { at, print })
  return {
    answered: () => write(storage, key, null),
    lost: () => {
      // With a bad signal there can be many; one of each version says enough.
      const known = under(storage, sendPrefix(userId, id)).some(([other, send]) => other !== key && send.lost && send.print === print)
      write(storage, key, known ? null : { at, print, lost: true })
    },
    broughtBack: async () => {
      if (Date.now() - at >= TOO_QUICK_MS) await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
      return Boolean(read(storage, deletedKey))
    },
  }
}

// Call right before a request that deletes the workout. Returns { done, failed }: done once the account doesn't have
// it, failed when it still does. Neither when nobody knows; the deletion waits in the queue then.
export function startDeletion(storage, userId, id) {
  const key = deletedPrefix(userId) + id
  const at = Date.now()
  const prints = [...new Set([...under(storage, sendPrefix(userId, id)).map(([, send]) => send.print), ...(read(storage, key)?.prints ?? [])])]
  if (!prints.length) return { done: () => {}, failed: () => {} }
  write(storage, key, { at, prints })
  return {
    done: () => write(storage, key, { at, prints, gone: Date.now() }),
    failed: () => write(storage, key, null),
  }
}

// The workout was put in the account by our own late request: queues deleting it again, over that very version only.
// Whatever else waits for the workout was decided later and stays. Returns whether it is queued.
export function takeBack(storage, userId, row) {
  if (loadChanges(storage, userId).some((c) => String(c.id) === String(row.id))) return false
  if (queueChange(storage, userId, { id: row.id, from: row, next: null })) return false
  write(storage, deletedPrefix(userId) + row.id, null)
  return true
}

// Among the account's rows, asked for at `askedAt`, finds workouts deleted before that and back in exactly a version
// that was still on its way, and queues the question whether to delete them. Returns whether there was any.
export function askAboutReturned(storage, userId, rows, askedAt) {
  let found = false
  for (const [key, { prints, gone }] of under(storage, deletedPrefix(userId))) {
    const row = gone < askedAt && rows.find((r) => key === deletedPrefix(userId) + r.id)
    if (!row || !Array.isArray(prints) || !prints.includes(printOf(row))) continue
    if (loadChanges(storage, userId).some((c) => String(c.id) === String(row.id))) continue
    if (queueChange(storage, userId, { id: row.id, from: row, next: null, conflict: { theirs: row, returned: true } })) continue
    write(storage, key, null)
    found = true
  }
  return found
}
