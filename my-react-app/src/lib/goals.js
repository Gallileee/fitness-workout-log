// src/lib/goals.js
// A goal for a lift ("100 kg for 5 repetitions") and when it could be reached. Goals are kept in the browser, for
// each user; the preferences would lose them to an older release open in another tab, which drops what it doesn't know.
// Pure functions that take the storage, tested with Vitest.
import { plural } from "./i18n.js"
import { exerciseKey } from "./plates.js"
import { formatWeight } from "./preferences.js"
import { SAME_WEIGHT } from "./records.js"
import { MAX_REPS_FOR_1RM, estimateOneRepMax, parseLocalDate } from "./stats.js"
import { toIsoDate } from "./adherence.js"
import { workingEntries } from "./warmups.js"

export const MAX_GOAL_REPS = MAX_REPS_FOR_1RM // more can't be compared with the 1RM estimates
const MAX_WEIGHT_KG = 1000
const MAX_GOALS = 200

export const goalsKey = (userId) => `fitness.goals.${userId}`

// { weight (kg), reps }, or null.
export function sanitizeGoal(value) {
  const weight = Number(value?.weight)
  const reps = Number(value?.reps)
  if (!(weight > 0 && weight <= MAX_WEIGHT_KG) || !(Number.isInteger(reps) && reps >= 1 && reps <= MAX_GOAL_REPS)) return null
  return { weight, reps }
}

// { "squat (barbell back)": { weight, reps } }
export function loadGoals(storage, userId) {
  try {
    const stored = JSON.parse(storage?.getItem(goalsKey(userId)) ?? "{}")
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {}
    const goals = Object.entries(stored).map(([name, goal]) => [exerciseKey(name), sanitizeGoal(goal)])
    return Object.fromEntries(goals.filter(([name, goal]) => name && goal).slice(0, MAX_GOALS))
  } catch {
    return {}
  }
}

export const goalFor = (goals, name) => (Object.hasOwn(goals ?? {}, exerciseKey(name)) ? goals[exerciseKey(name)] : null)

// Saves a goal, or removes it (null). Returns all goals, or null when the browser can't keep them.
export function saveGoal(storage, userId, name, goal) {
  const goals = loadGoals(storage, userId) // another tab may have changed them
  delete goals[exerciseKey(name)]
  if (goal) goals[exerciseKey(name)] = goal
  try {
    if (!storage) return null
    storage.setItem(goalsKey(userId), JSON.stringify(goals))
    return goals
  } catch {
    return null
  }
}

// Whether a set ({ weight (kg), reps }) is enough. The form shows weights rounded to 0.1 kg.
export const reaches = (set, goal) => Number(set.weight) >= goal.weight - SAME_WEIGHT && Number(set.reps) >= goal.reps

const doneOn = (sessions, goal) =>
  sessions
    .filter(({ date, entries }) => parseLocalDate(date) && workingEntries(entries).some((ex) => Number(ex.sets) >= 1 && reaches(ex, goal)))
    .map(({ date }) => date)

export const isReached = (sessions, goal) => doneOn(sessions, goal).length > 0

// "100 kg na 5 opakování"
export const goalText = ({ weight, reps }, units) =>
  plural(reps, "{weight} na {n} opakování", "{weight} na {n} opakování", "{weight} na {n} opakování", { weight: formatWeight(weight, units) })

// --- When

const WINDOW_DAYS = 84 // the pace of older training says little about now
const BREAK_DAYS = 21 // getting back to old weights is faster than getting past them
const OLD_DAYS = 28
const MIN_DAYS = 28
const MIN_SESSIONS = 6
const RECENT_DAYS = 42
const HORIZON_DAYS = 182 // no latest day further than this
// Chosen on simulated lifters whose progress slows down, with bad days, lighter weeks and plateaus (goals.test.js).
const LUCK = 0.012 // a good day is this much over the usual level
const FAST = 0.7 // the pace only 3 in 10 comparisons of two sessions beat
const SLOW = 0.8
const MARGIN = 0.01
const SLOWING_DAYS = 84 // the pace falls to a third in this time

const daysBetween = (from, to) => Math.round((to - from) / 86_400_000)

function quantile(values, part) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (sorted.length - 1) * part
  const low = sorted[Math.floor(at)]
  return low + (sorted[Math.ceil(at)] - low) * (at - Math.floor(at))
}
const median = (values) => quantile(values, 0.5)

// kg a day between every two sessions that aren't close to each other. Their median is the pace: unlike a fitted
// line it isn't moved by a few lighter or bad days.
function paces(points, apart) {
  const found = []
  points.forEach((a, i) => {
    for (const b of points.slice(i + 1)) if (b.day - a.day >= apart) found.push((b.e1rm - a.e1rm) / (b.day - a.day))
  })
  return found
}

// sessions: exerciseSessions() of the exercise. history: its oneRepMaxHistory(), oldest first. on: today.
// Returns { state, needed, ... }; needed is the goal as an estimated 1RM:
//   "reached"  date: the first day with such a set
//   "few"      not enough training to tell (also after a break)
//   "old"      not trained for four weeks
//   "ready"    level: the estimate is there already, only the set itself isn't
//   "flat"     level: doesn't get better now
//   "open"     level, from: not before this day; later can't be told
//   "range"    level, from, to
// level: the usual estimated 1RM now.
export function goalProgress(sessions, history, goal, { on }) {
  const needed = estimateOneRepMax(goal.weight, goal.reps)
  const done = doneOn(sessions, goal)
  if (done.length) return { state: "reached", needed, date: done.reduce((a, b) => (a < b ? a : b)) }

  const all = history.map(({ date, e1rm }) => ({ day: daysBetween(new Date(1970, 0, 1), parseLocalDate(date)), e1rm }))
  const today = daysBetween(new Date(1970, 0, 1), on)
  const now = all.at(-1)?.day
  if (now === undefined) return { state: "few", needed }
  if (today - now > OLD_DAYS) return { state: "old", needed }
  const afterBreak = all.findLastIndex((point, i) => i > 0 && point.day - all[i - 1].day > BREAK_DAYS)
  const points = all.slice(Math.max(0, afterBreak)).filter(({ day }) => now - day <= WINDOW_DAYS)
  const every = paces(points, 14)
  if (points.length < MIN_SESSIONS || now - points[0].day < MIN_DAYS || !every.length) return { state: "few", needed }

  const pace = median(every)
  const level = median(points.map(({ day, e1rm }) => e1rm + pace * (now - day)))
  if (level >= needed) return { state: "ready", needed, level }
  if (pace * 7 < level * 0.0005) return { state: "flat", needed, level }

  const dayIn = (days) => {
    const date = new Date(1970, 0, 1)
    date.setDate(date.getDate() + Math.max(today + 1, now + Math.round(days)))
    return toIsoDate(date)
  }
  const missing = needed - level
  const from = dayIn((missing - level * LUCK) / quantile(every, FAST))
  // Latest: the slower of the two paces, a little less, and falling.
  const recent = paces(points.filter(({ day }) => now - day <= RECENT_DAYS), 10)
  const slower = SLOW * Math.min(pace, recent.length >= 3 ? median(recent) : pace)
  const share = (missing + level * MARGIN) / (slower * SLOWING_DAYS)
  const days = slower > 0 && share < 1 ? -SLOWING_DAYS * Math.log(1 - Math.max(0, share)) : Infinity
  return days <= HORIZON_DAYS ? { state: "range", needed, level, from, to: dayIn(days) } : { state: "open", needed, level, from }
}
