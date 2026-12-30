import { expect, test, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutForm from "./WorkoutForm"

const history = [
  { id: 1, date: "2026-12-20", type: "push", exercises: [
    { name: "Bench", sets: 1, reps: 1, weight: 100 },
    { name: "Bench", sets: 4, reps: 6, weight: 80, rpe: 8 },
    { name: "Fly", sets: 3, reps: 12, weight: 15, superset: "1" },
    { name: "Dip", sets: 3, reps: 8, weight: -20, superset: "1" },
    { name: "Plank", sets: 2, reps: 45, weight: 0, timed: true },
  ] },
]
const names = ["Bench", "Fly", "Dip", "Plank"]
function setup(props) {
  const onSave = vi.fn()
  const start = vi.fn()
  render(<WorkoutForm initialDate="2026-12-30" initialType="push" history={history} plannedExercises={names} restTimer={{ start, stop: () => {} }} restSeconds={90} onSave={onSave} onCancel={() => {}} {...props} />)
  return { user: userEvent.setup(), onSave, start }
}
const saved = async (user, onSave) => {
  await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
  return onSave.mock.calls.at(-1)[0].exercises.map(({ id, ...ex }) => (expect(id).toBeTruthy(), ex))
}

test("all of last time, in its order, with its supersets, and no rest", async () => {
  const { user, onSave, start } = setup()
  await user.click(screen.getByRole("button", { name: "Přidat všechny 4 cviky" }))
  expect(start).not.toHaveBeenCalled()
  await waitFor(() => expect(document.activeElement.getAttribute("aria-label")).toBe("Série 1 hotová, Bench"))
  expect(screen.queryByRole("button", { name: /^Přidat všech/ })).toBeNull()
  expect(await saved(user, onSave)).toEqual([
    { name: "Bench", sets: 4, reps: 6, weight: 80 },
    { name: "Fly", sets: 3, reps: 12, weight: 15, superset: "1" },
    { name: "Dip", sets: 3, reps: 8, weight: -20, superset: "1" },
    { name: "Plank", sets: 2, reps: 45, weight: 0, timed: true },
  ])
})

test("only what isn't there yet", async () => {
  const { user, onSave } = setup({ initialExercises: [{ id: 9, name: "fly", sets: 1, reps: 1, weight: 1 }] })
  await user.click(screen.getByRole("button", { name: "Přidat všechny 3 cviky" }))
  expect((await saved(user, onSave)).map((ex) => ex.name)).toEqual(["fly", "Bench", "Dip", "Plank"])
})

test("one left is added as before", () => {
  setup({ plannedExercises: ["Bench"] })
  expect(screen.queryByRole("button", { name: /^Přidat (1|všech)/ })).toBeNull()
})

test("a template with no history: its numbers, and the usual ones for what it doesn't say", async () => {
  const template = { id: 1, name: "T", type: "push", exercises: [{ name: "Row", sets: 5, reps: 5, weight: 60, superset: "1" }, { name: "Side Plank", sets: 2, reps: 40, weight: 0, timed: true, superset: "1" }] }
  const { user, onSave } = setup({ history: [], templates: [template] })
  await user.selectOptions(screen.getByLabelText("Šablona"), "1")
  await user.click(screen.getByRole("button", { name: "Přidat všechny 2 cviky" }))
  expect(await saved(user, onSave)).toEqual([{ name: "Row", sets: 5, reps: 5, weight: 60, superset: "1" }, { name: "Side Plank", sets: 2, reps: 40, weight: 0, timed: true, superset: "1" }])
})
