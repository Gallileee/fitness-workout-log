// src/lib/warmups.js
// Warm-up sets. They are entries next to an exercise's working ones, { name, sets: 0, warmupSets: 2, reps,
// weight }: whatever counts `sets` leaves them out by itself, also a version of the app from before them.
// Kept without imports, because everything that reads entries uses it. Pure functions, tested with Vitest.

const whole = (value) => Math.trunc(Number(value)) || 0

export const isWarmup = (ex) => whole(ex?.warmupSets) >= 1 && !(whole(ex?.sets) >= 1)

// How many sets an entry stands for, warm-ups too.
export const setsIn = (ex) => whole(isWarmup(ex) ? ex.warmupSets : ex?.sets)

// An entry's own fields for that many sets.
export const setFields = (count, warmup) => (warmup ? { sets: 0, warmupSets: count } : { sets: count })

export const hasWarmups = (workout) => (workout?.exercises ?? []).some(isWarmup)

// The entries without the warm-ups.
export const workingEntries = (entries) => entries.filter((ex) => !isWarmup(ex))
