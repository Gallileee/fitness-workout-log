/* global process */
// Workouts that no version of the app writes: from an old one, another client or a hand in the database. Nothing may
// fall over them, because the lifter would lose the whole app and not only the one workout.
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, test, vi } from "vitest"
import ExerciseHistory from "./components/ExerciseHistory"
import MuscleVolume from "./components/MuscleVolume"
import PersonalRecords from "./components/PersonalRecords"
import StatsSummary from "./components/StatsSummary"
import TrainingCalendar from "./components/TrainingCalendar"
import WorkoutForm from "./components/WorkoutForm"
import WorkoutList from "./components/WorkoutList"
import WorkoutSummary from "./components/WorkoutSummary"
import { readableWorkout } from "./lib/readable"
import { workoutsToCsv } from "./lib/csvExport"
import { csvToWorkouts, planImport } from "./lib/csvImport"
import { standingRecords } from "./lib/records"
import { templateFromWorkout } from "./lib/templates"
import { sanitizeDraft } from "./lib/workoutDraft"
import { summarizeWorkout } from "./lib/workoutSummary"

const numbers = (seed) => (n) => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
  return (seed >> 8) % n
}
const ODD = [undefined, null, "", "x", "8", -1, 0, 1, 3, 2.5, 1e9, NaN, true, [], {}]

function oddWorkouts(random) {
  const odd = (...usual) => (random(3) ? usual[random(usual.length)] : ODD[random(ODD.length)])
  const exercise = () =>
    random(15) === 0
      ? ODD[random(4)]
      : { id: odd(1, 2, 3), name: odd("Plank", "Bench Press (Barbell)", "Squat"), sets: odd(1, 3, 4), reps: odd(5, 8, 45), weight: odd(0, 60, 82.5), warmupSets: odd(undefined, 2), rpe: odd(undefined, 8), timed: odd(undefined, true), superset: odd(undefined, "1") }
  return Array.from({ length: 1 + random(6) }, (_, i) => ({
    id: `w${i}`,
    date: odd("2026-12-28", "2026-12-20", "2026-11-02"),
    type: odd("push", "legs", "core"),
    note: odd("", "dobré"),
    exercises: random(12) ? Array.from({ length: random(6) }, exercise) : ODD[random(4)],
  }))
}

afterEach(cleanup)

describe.each(Array.from({ length: Number(process.env.RANDOM_RUNS ?? 25) }, (_, i) => i + 1))("damaged workouts %i", (seed) => {
  const workouts = oddWorkouts(numbers(seed)).map(readableWorkout)
  const today = new Date(2026, 11, 30)
  const each = (what) => workouts.forEach((w) => what(w))

  test.each([
    ["the list", () => render(<WorkoutList workouts={workouts} units="metric" records={standingRecords(workouts)} onEdit={() => {}} onDelete={() => {}} onOpenExercise={() => {}} onSaveTemplate={() => {}} templates={[]} emptyText="" pageSize={10} />)],
    ["the summary", () => render(<StatsSummary workouts={workouts} today={today} units="metric" source="all" onSourceChange={() => {}} />)],
    ["records", () => render(<PersonalRecords workouts={workouts} today={today} units="imperial" onOpenExercise={() => {}} />)],
    ["muscles", () => render(<MuscleVolume workouts={workouts} today={today} assigned={{}} onAssign={() => {}} />)],
    ["the calendar", () => render(<TrainingCalendar workouts={workouts} today={today} onShowDay={() => {}} />)],
    ["the form with a history", () => render(<WorkoutForm initialDate="2026-12-30" initialType="core" history={workouts} onSave={() => {}} onCancel={() => {}} />)],
    ["the form over each", () =>
      each((w) => {
        render(<WorkoutForm isEditing initialDate={w.date} initialType={w.type} initialExercises={w.exercises} initialNote={w.note} onSave={() => {}} onCancel={() => {}} />)
        cleanup()
      })],
    ["a history of an exercise", () => {
      HTMLDialogElement.prototype.showModal ??= () => {}
      for (const name of ["Plank", "Squat"]) {
        render(<ExerciseHistory name={name} workouts={workouts} records={standingRecords(workouts)} units="metric" today={today} goal={{ weight: 100, reps: 5 }} onGoalChange={() => {}} onRename={() => {}} onClose={() => {}} />)
        cleanup()
      }
    }],
    ["the summary of each", () =>
      each((w) => {
        render(<WorkoutSummary workout={w} summary={summarizeWorkout(w, workouts, {})} units="metric" onClose={() => {}} />)
        cleanup()
      })],
    ["CSV and back", () => {
      const { workouts: read } = csvToWorkouts(workoutsToCsv(workouts))
      planImport(read, workouts)
    }],
    ["templates and drafts", () => each((w) => [templateFromWorkout(w, "T"), sanitizeDraft(w)])],
  ])("%s", (_, use) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    use()
    const said = error.mock.calls.map(([text]) => String(text)).filter((text) => !/unique "key"|same key/.test(text))
    error.mockRestore()
    expect(said).toEqual([])
    expect(screen).toBeTruthy()
  })
})
