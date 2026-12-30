// src/lib/perExercise.js
// Something the lifter keeps for single exercises (a goal, a note), in the browser, for each user:
// { "squat (barbell back)": value }. Not in the preferences: an older release open in another tab drops from those what it
// doesn't know. Pure functions that take the storage, tested with Vitest through goals.js and exerciseNotes.js.
import { exerciseKey } from "./plates.js"

const MAX_ENTRIES = 200

// name: part of the storage key. sanitize(value): the value cleaned up, or null when it isn't one.
export function perExercise(name, sanitize) {
  const keyFor = (userId) => `fitness.${name}.${userId}`

  function sanitizeAll(stored) {
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {}
    const entries = Object.entries(stored).map(([exercise, value]) => [exerciseKey(exercise), sanitize(value)])
    return Object.fromEntries(entries.filter(([exercise, value]) => exercise && value !== null).slice(0, MAX_ENTRIES))
  }

  function load(storage, userId) {
    try {
      return sanitizeAll(JSON.parse(storage?.getItem(keyFor(userId)) ?? "{}"))
    } catch {
      return {}
    }
  }

  // Returns all of them, or null when the browser can't keep them.
  function write(storage, userId, all) {
    try {
      if (!storage) return null
      storage.setItem(keyFor(userId), JSON.stringify(all))
      return all
    } catch {
      return null
    }
  }

  return {
    keyFor,
    load,
    write,
    sanitizeAll,
    find: (all, exercise) => (Object.hasOwn(all ?? {}, exerciseKey(exercise)) ? all[exerciseKey(exercise)] : null),
    // Saves a value, or removes it (null).
    save(storage, userId, exercise, value) {
      const all = load(storage, userId) // another tab may have changed them
      delete all[exerciseKey(exercise)]
      if (value !== null) all[exerciseKey(exercise)] = value
      return write(storage, userId, all)
    },
    // The exercise has another name now. One that is there under the new name stays.
    rename(storage, userId, from, to) {
      const all = load(storage, userId)
      const [old, next] = [exerciseKey(from), exerciseKey(to)]
      if (old === next || !Object.hasOwn(all, old)) return all
      if (!Object.hasOwn(all, next)) all[next] = all[old]
      delete all[old]
      return write(storage, userId, all)
    },
  }
}
