// src/lib/supersets.js
// Supersets: exercises done in turns, with one rest after all of them. An entry keeps a mark, `superset`, and
// exercises next to each other with the same mark are one superset. So nothing has to be repaired when one is
// removed or moved away: a mark that is alone means nothing, and it is a superset again when the exercise comes back.
// `groups` is what groupExercises (lib/setLog.js) returns. Pure functions, tested with Vitest.

const MAX_MARK = 40

const markOf = (ex) => String(ex?.superset ?? "").trim().slice(0, MAX_MARK)

// The field for an entry made from `ex`, or nothing: { superset } | {}.
export const supersetField = (ex) => (markOf(ex) ? { superset: markOf(ex) } : {})

const groupMark = (group) => group.entries.map(markOf).find(Boolean) ?? ""

// For each exercise the positions of all that are in its superset, or null: [null, [1, 2], [1, 2]].
export function supersetsOf(groups) {
  const runs = []
  groups.forEach((group, i) => {
    const mark = groupMark(group)
    if (i > 0 && mark && mark === groupMark(groups[i - 1])) runs.at(-1).push(i)
    else runs.push([i])
  })
  return runs.flatMap((run) => run.map(() => (run.length > 1 ? run : null)))
}

// The way they are written in gyms: A1, A2, then B1, B2; null for an exercise on its own.
export function supersetLabels(groups) {
  let letter = -1
  return supersetsOf(groups).map((run, i) => {
    if (!run) return null
    if (run[0] === i) letter++
    return String.fromCharCode(65 + (letter % 26)) + (run.indexOf(i) + 1)
  })
}

function newMark(groups) {
  const used = new Set(groups.flatMap((group) => group.entries.map(markOf)))
  let n = 1
  while (used.has(String(n))) n++
  return String(n)
}

// The entries of all exercises, with those at `positions` marked `mark` ("" takes the mark away).
const marked = (groups, marks) =>
  groups.flatMap((group, i) =>
    marks.has(i)
      ? group.entries.map((ex) => {
          const entry = { ...ex, superset: marks.get(i) }
          if (!marks.get(i)) delete entry.superset
          return entry
        })
      : group.entries,
  )

// The exercise at `at` and the next one in one superset, with what they already were in one with. Returns the entries.
export function joinNext(groups, at) {
  if (at < 0 || at + 1 >= groups.length) return marked(groups, new Map())
  const runs = supersetsOf(groups)
  const mark = newMark(groups)
  return marked(groups, new Map([...(runs[at] ?? [at]), ...(runs[at + 1] ?? [at + 1])].map((i) => [i, mark])))
}

// The superset cut after the exercise at `at`. Two and more on one side stay one.
export function splitAfter(groups, at) {
  const run = supersetsOf(groups)[at] ?? []
  const [before, after] = [run.filter((i) => i <= at), run.filter((i) => i > at)]
  const mark = newMark(groups)
  return marked(
    groups,
    new Map([
      ...before.map((i) => [i, before.length > 1 ? groupMark(groups[i]) : ""]),
      ...after.map((i) => [i, after.length > 1 ? mark : ""]),
    ]),
  )
}

const keyOf = (name) => String(name ?? "").trim().toLowerCase()

// Whether the two exercises are in one superset there.
export function areTogether(groups, a, b) {
  const [first, second] = [keyOf(a), keyOf(b)]
  return supersetsOf(groups).some((run) => {
    const names = (run ?? []).map((i) => keyOf(groups[i].name))
    return first !== second && names.includes(first) && names.includes(second)
  })
}

// Whose set comes now: the first of those with the fewest done. counts: { done, total } of the working sets by
// position. Null when all are done.
export function turnIn(run, counts) {
  const open = run.filter((i) => counts[i].done < counts[i].total)
  const fewest = Math.min(...open.map((i) => counts[i].done))
  return open.find((i) => counts[i].done === fewest) ?? null
}

// Whether the round isn't over after a set of the exercise at `at`: another one has done fewer, and has some left.
export const roundGoesOn = (run, counts, at) => run.some((i) => counts[i].done < Math.min(counts[at].done, counts[i].total))
