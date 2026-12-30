// src/lib/stall.js
// Whether a lift is stuck, and the lighter workout to try then. A false alarm costs the lifter progress and a
// late one only a week, so the rule waits. Pure functions, tested with Vitest.
import { bestSets } from "./exerciseHistory.js"
import { KG_PER_LB, fromDisplayWeight } from "./preferences.js"
import { WEIGHT_STEP } from "./progression.js"
import { workingSets } from "./setLog.js"
import { parseLocalDate } from "./stats.js"
import { isTimed, timedField } from "./timed.js"
import { workingEntries } from "./warmups.js"

const ATTEMPTS = 4 // sessions in a row that weren't better
const MIN_DAYS = 14 // since the last better one
const BREAK_DAYS = 21 // a longer break starts from nothing
const RECENT_DAYS = 28 // a lift left alone for longer isn't stuck
const LIGHTER = 0.9 // this part of the last working weight or less, with less work, is a rest, not an attempt
const ROUNDING = 0.01 // a weight in lb is stored to 0.01 kg: 180 lb is a little over 90 % of 200 lb
const MORE_WORK = 1.01 // so that a weight rounded to 0.1 kg isn't progress

const daysBetween = (from, to) => Math.round((to - from) / 86_400_000)
const sameSet = (a, b) => a.reps === b.reps && a.weight === b.weight && isTimed(a) === isTimed(b)
// Repetitions alone where there is no weight.
const workOf = (entries) => workingEntries(entries).reduce((sum, ex) => sum + ex.sets * ex.reps * (Number(ex.weight) > 0 ? Number(ex.weight) : 1), 0)

// sessions: exerciseSessions() of one exercise, newest first. on: the day to judge it on (null: right after the newest session).
// attempts: sessions since the last better one (betterOn, its date) or lighter one. lighter: the newest session
// was a lighter one, and `before` has the entries of the one before it.
export function liftProgress(sessions, { on }) {
  let state = { attempts: 0, betterOn: null, lighter: false, before: null }
  let last = null // { day, weight, work, entries } of the session before
  let best = [] // the best sets since the last break
  let mostWork = 0

  for (const { date, entries } of [...sessions].reverse()) {
    const day = parseLocalDate(date)
    const working = workingSets(entries)
    if (!day || !working) continue
    if (last && daysBetween(last.day, day) > BREAK_DAYS) {
      last = null
      best = []
      mostWork = 0
    }
    const nextBest = bestSets([{ date, entries }, { date, entries: best.map((set) => ({ ...set, sets: 1 })) }]) // newest first
    const work = workOf(entries)
    const better = work > mostWork * MORE_WORK || nextBest.some((set) => !best.some((old) => sameSet(old, set)))
    const lighter = last !== null && working.weight > 0 && working.weight <= last.weight * LIGHTER + ROUNDING && work < last.work
    state = {
      attempts: better || lighter ? 0 : state.attempts + 1,
      betterOn: better ? date : state.betterOn,
      lighter: lighter && !better,
      before: lighter && !better ? last.entries : null,
    }
    best = nextBest
    mostWork = Math.max(mostWork, work)
    last = { day, weight: working.weight, work, entries }
  }

  const stalled =
    state.attempts >= ATTEMPTS && daysBetween(parseLocalDate(state.betterOn), last.day) >= MIN_DAYS && (!on || daysBetween(last.day, on) <= RECENT_DAYS)
  return { stalled, ...state }
}

// From the working sets of the last session (workingSets in lib/setLog.js).
export function lighterWorkout({ sets, reps, weight, timed }, units) {
  const step = WEIGHT_STEP[units] ?? WEIGHT_STEP.metric
  const target = weight < 0 ? weight / LIGHTER : weight * LIGHTER // more help is lighter
  // Not through toDisplayWeight(): 2.475 rounded to 2.5 wouldn't be lighter enough. A weight in lb is stored to 0.01 kg.
  const shown = units === "imperial" ? target / KG_PER_LB : target
  const onPlates = fromDisplayWeight(Math.floor(shown / step + 0.005) * step, units)
  return { sets: Math.min(sets, Math.max(2, sets - 1)), reps, weight: weight < 0 || onPlates > 0 ? onPlates : target, ...timedField({ timed }) }
}
