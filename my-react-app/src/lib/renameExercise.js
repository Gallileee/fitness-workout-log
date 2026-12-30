// src/lib/renameExercise.js
// One exercise under another name everywhere: in the workouts, the templates and what is set for it. With the name
// of another exercise the two become one. Names are the same exercise in any letters, as everywhere in the app.
// Pure functions, tested with Vitest.
import { exerciseKey } from "./plates.js"
import { withExerciseMuscle, withExerciseRepRange, withPlateLoading } from "./preferences.js"

export const MAX_NAME = 100

const renamed = (exercises, key, to) => exercises.map((ex) => (exerciseKey(ex?.name) === key ? { ...ex, name: to } : ex))

// What would change: { to, workouts: [{ workout, exercises }], joins }. joins: how many workouts have the exercise
// it would become one with. Workouts written the new way already aren't in it, so doing it again finishes what an
// interruption left. Null when there is nothing to do.
export function planRename(workouts, from, name) {
  const to = String(name ?? "").trim()
  const key = exerciseKey(from)
  if (!to || to.length > MAX_NAME || !key) return null
  const list = Array.isArray(workouts) ? workouts : []
  const changed = list
    .filter((w) => (w.exercises || []).some((ex) => exerciseKey(ex?.name) === key && ex.name !== to))
    .map((workout) => ({ workout, exercises: renamed(workout.exercises, key, to) }))
  if (!changed.length) return null
  const other = exerciseKey(to)
  const joins = other === key ? 0 : list.filter((w) => (w.exercises || []).some((ex) => exerciseKey(ex?.name) === other)).length
  return { to, workouts: changed, joins }
}

export const renameInTemplates = (templates, from, to) =>
  templates.filter((t) => t.exercises.some((ex) => exerciseKey(ex.name) === exerciseKey(from) && ex.name !== to)).map((t) => ({ ...t, exercises: renamed(t.exercises, exerciseKey(from), to) }))

// What is set for the exercise goes with it, unless the other one has its own. Muscles are saved in the account too:
// `muscle` is the one to move there, if any.
export function renameInPreferences(preferences, from, to) {
  const [old, next] = [exerciseKey(from), exerciseKey(to)]
  const muscle = old !== next && !preferences.exerciseMuscles[next] ? preferences.exerciseMuscles[old] : undefined
  if (old === next) return { preferences, muscle }
  const move = (map, put) => put(map[old] && !map[next] ? put(map, to, map[old]) : map, from, "")
  const importNames = Object.fromEntries(Object.entries(preferences.importNames).map(([name, target]) => [name, exerciseKey(target) === old ? to : target]))
  return {
    muscle,
    preferences: {
      ...preferences,
      importNames,
      exerciseRepRanges: move(preferences.exerciseRepRanges, withExerciseRepRange),
      plateLoading: move(preferences.plateLoading, withPlateLoading),
      exerciseMuscles: move(preferences.exerciseMuscles, withExerciseMuscle),
    },
  }
}
