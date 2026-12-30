// src/lib/settingsFile.js
// What is kept only in this browser (settings, goals, notes and rests of exercises) as a file for another device.
// Everything is cleaned up by the same functions as what the browser stores, so a damaged or foreign file can't put the
// app into a state it doesn't know. Pure functions, tested with Vitest.
import { exerciseNotes } from "./exerciseNotes.js"
import { goalStore } from "./goals.js"
import { DEFAULT_PREFERENCES, sanitizePreferences } from "./preferences.js"
import { t } from "./i18n.js"

const APP = "fitness-workout-log"
const VERSION = 1
export const MAX_SETTINGS_BYTES = 1024 * 1024

export const settingsToText = ({ preferences, goals, notes }) => JSON.stringify({ app: APP, version: VERSION, preferences, goals, notes }, null, 2)

export const settingsFileName = (iso) => `fitness-settings-${iso}.json`

// { preferences, goals, notes }, or throws with what is wrong with the file.
export function textToSettings(text) {
  let data
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ""))
  } catch {
    data = null
  }
  if (data?.app !== APP) throw new Error(t("Tohle není soubor s nastavením z téhle aplikace."))
  if (!(data.version <= VERSION)) throw new Error(t("Soubor je z novější verze aplikace. Načti ji nejdřív i tady."))
  return {
    preferences: sanitizePreferences(data.preferences),
    goals: goalStore.sanitizeAll(data.goals),
    notes: exerciseNotes.sanitizeAll(data.notes),
  }
}

// The settings of the file, and what both have for single exercises: what is only here stays, the same exercise is
// taken from the file. Muscles are the account's own (lib/exerciseMusclesStore.js), so those here stay.
export function mergeSettings(here, file) {
  const maps = ["plateLoading", "exerciseRepRanges", "importNames"]
  return {
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...file.preferences,
      ...Object.fromEntries(maps.map((map) => [map, { ...here.preferences[map], ...file.preferences[map] }])),
      exerciseMuscles: { ...file.preferences.exerciseMuscles, ...here.preferences.exerciseMuscles },
    },
    goals: { ...here.goals, ...file.goals },
    notes: { ...here.notes, ...file.notes },
  }
}
