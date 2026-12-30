// src/lib/templates.js
// Workout templates ("Push A"): a named list of exercises with target sets,
// reps and weight (kg), stored in the Supabase table `workout_templates`
// (see supabase/migrations). Saved from a workout in the history, used to start
// a new workout. The client is passed in, so the functions can be tested with a
// fake instead of a real Supabase project.
import { groupExercises, workingSets } from "./setLog.js"
import { isHelped } from "./assisted.js"
import { supersetField, supersetsOf } from "./supersets.js"
import { timedField } from "./timed.js"
import { workingEntries } from "./warmups.js"
import { WORKOUT_TYPES } from "./workoutTypes.js"
import { getLanguage, t } from "./i18n.js"

export const TEMPLATES_TABLE = "workout_templates"
export const MAX_TEMPLATE_NAME = 40
export const MAX_TEMPLATE_EXERCISES = 30

const TYPES = new Set(WORKOUT_TYPES.map((t) => t.value))
const positiveInt = (n) => (Number.isInteger(Number(n)) && Number(n) >= 1 ? Number(n) : 1)
const weightKg = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0)

// A row (or anything shaped like one) as { id, name, type, exercises }, with
// unknown types as "other" and every exercise named and numbered; null when
// the row has no name or no exercise.
export function normalizeTemplate(row) {
  const name = String(row?.name ?? "").trim()
  const exercises = (Array.isArray(row?.exercises) ? row.exercises : [])
    .map((ex) => ({
      name: String(ex?.name ?? "").trim(),
      sets: positiveInt(ex?.sets),
      reps: positiveInt(ex?.reps),
      weight: isHelped(ex?.name) ? -Math.abs(weightKg(ex?.weight)) || 0 : weightKg(ex?.weight),
      ...timedField(ex),
      ...supersetField(ex),
    }))
    .filter((ex) => ex.name)
    .slice(0, MAX_TEMPLATE_EXERCISES)
  if (!name || !exercises.length) return null
  return { id: row?.id ?? null, name, type: TYPES.has(row?.type) ? row.type : "other", exercises }
}

// Templates sorted by name, as the language on the screen sorts them.
export function sortTemplates(templates) {
  return [...templates].sort((a, b) => a.name.localeCompare(b.name, getLanguage()))
}

// The error for a template name, or "" when it can be saved.
export function templateNameError(name) {
  const trimmed = String(name ?? "").trim()
  if (!trimmed) return t("Zadej název šablony.")
  if (trimmed.length > MAX_TEMPLATE_NAME) return t("Název může mít nejvýš {most} znaků.", { most: MAX_TEMPLATE_NAME })
  return ""
}

// The template a workout would be saved as: its type and exercises (without
// the app's ids), in order. Null when it has no exercises. A template has one target per
// exercise: for sets that differ, the working sets. Warm-ups aren't in it.
export function templateFromWorkout(workout, name) {
  const groups = groupExercises(workout?.exercises)
  const supersets = supersetsOf(groups)
  const exercises = groups
    .map((group, i) => ({ name: group.name, entries: workingEntries(group.entries), superset: supersets[i] ? `${supersets[i][0] + 1}` : "" }))
    .filter(({ entries }) => entries.length)
    .map(({ name, entries, superset }) => ({ ...(entries.length === 1 ? entries[0] : { name, ...workingSets(entries) }), superset }))
  return normalizeTemplate({ name, type: workout?.type, exercises })
}

// The template with this name (any case), if there is one.
export function findTemplate(templates, name) {
  const key = String(name ?? "").trim().toLowerCase()
  return templates.find((t) => t.name.toLowerCase() === key) ?? null
}

// The user's templates, sorted by name. Throws on database errors (e.g. the
// migration was not run), so the caller can say templates aren't available.
export async function loadTemplates(client, userId) {
  const { data, error } = await client.from(TEMPLATES_TABLE).select("*").eq("user_id", userId)
  if (error) throw error
  return sortTemplates((data || []).map(normalizeTemplate).filter(Boolean))
}

// Saves a template; one with the same name is replaced. Returns the saved one.
export async function saveTemplate(client, userId, template) {
  const valid = normalizeTemplate(template)
  if (!valid) throw new Error(t("Šablona potřebuje název a aspoň jeden cvik."))
  const { data, error } = await client
    .from(TEMPLATES_TABLE)
    .upsert(
      { user_id: userId, name: valid.name, type: valid.type, exercises: valid.exercises, updated_at: new Date().toISOString() },
      { onConflict: "user_id,name" },
    )
    .select()
    .single()
  if (error) throw error
  return normalizeTemplate(data)
}

export async function deleteTemplate(client, userId, id) {
  const { error } = await client.from(TEMPLATES_TABLE).delete().eq("id", id).eq("user_id", userId)
  if (error) throw error
}

// The name to save under: an existing template's spelling when the name only
// differs in case, so saving "push a" replaces "Push A" instead of adding a twin.
export function templateSaveName(templates, name) {
  return findTemplate(templates, name)?.name ?? String(name ?? "").trim()
}

// The list after saving `saved`: it replaces a template with the same name.
export function withTemplate(templates, saved) {
  return sortTemplates([...templates.filter((t) => t.name.toLowerCase() !== saved.name.toLowerCase()), saved])
}
