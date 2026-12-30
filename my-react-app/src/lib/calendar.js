// src/lib/calendar.js
// The days of the last weeks and how much was done on each, for the training calendar.
// Pure functions, tested with Vitest.
import { startOfWeek, toIsoDate } from "./adherence.js"
import { parseLocalDate, workoutVolume } from "./stats.js"
import { setCount } from "./setLog.js"
import { workingEntries } from "./warmups.js"

export const LEVELS = 4

const plusDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
const daysBetween = (from, to) => Math.round((parseLocalDate(to) - parseLocalDate(from)) / 86_400_000)

const MONTH_WEEKS = 3 // a month's name is about this wide

// The day to name a month by over each week, or null: the first of a month, or the first day of all if its month has
// enough weeks left.
export function monthLabels(weeks) {
  const labels = weeks.map(({ days }) => days.find((day) => day?.date.endsWith("-01"))?.date ?? null)
  if (labels.length && !labels.slice(0, MONTH_WEEKS).some(Boolean)) labels[0] = weeks[0].start
  // One in the last column would stick out.
  return labels.map((date, i) => (i < labels.length - 1 ? date : null))
}

// { weeks: [{ start, days: [{ date, types, sets, volume, level }] }], count, perWeek, longestGap }, oldest week first,
// Monday first. A day after `today` is null, and one without training has level 0. sets: working sets.
// level: 1 to LEVELS, by the sets of the day next to the lifter's own big days (one marathon doesn't make the rest pale).
// count, perWeek: workouts, and how many in a week since the first one here. longestGap: whole days without training between two trained ones.
export function trainingCalendar(workouts, { today, weeks: length }) {
  const first = plusDays(startOfWeek(today), -7 * (length - 1))
  const last = toIsoDate(today)
  const done = new Map()
  let total = 0
  for (const workout of workouts || []) {
    if (!parseLocalDate(workout?.date) || workout.date < toIsoDate(first) || workout.date > last) continue
    const day = done.get(workout.date) ?? { types: [], sets: 0, volume: 0 }
    if (!day.types.includes(workout.type)) day.types.push(workout.type)
    day.sets += setCount(workingEntries((workout.exercises || []).filter(Boolean)))
    day.volume += workoutVolume(workout)
    done.set(workout.date, day)
    total++
  }

  const sizes = [...done.values()].map((day) => day.sets).sort((a, b) => a - b)
  const big = sizes[Math.floor((sizes.length - 1) * 0.9)] || 1
  const levelOf = (sets) => Math.min(LEVELS, Math.max(1, Math.ceil((sets / big) * LEVELS)))

  const weeks = Array.from({ length }, (_, week) => {
    const start = plusDays(first, 7 * week)
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = toIsoDate(plusDays(start, i))
      if (date > last) return null
      const day = done.get(date)
      return day ? { date, ...day, level: levelOf(day.sets) } : { date, types: [], sets: 0, volume: 0, level: 0 }
    })
    return { start: toIsoDate(start), days }
  })

  const dates = [...done.keys()].sort()
  const since = dates.length ? toIsoDate(startOfWeek(parseLocalDate(dates[0]))) : null
  return {
    weeks,
    count: total,
    perWeek: since ? total / Math.max(1, (daysBetween(since, last) + 1) / 7) : 0,
    longestGap: dates.slice(1).reduce((longest, date, i) => Math.max(longest, daysBetween(dates[i], date) - 1), 0),
  }
}
