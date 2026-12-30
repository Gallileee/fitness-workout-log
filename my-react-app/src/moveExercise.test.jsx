// The order of exercises in the open form.
import { expect, test, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutForm from "./components/WorkoutForm"

const ex = (name, id) => ({ id, name, sets: 2, reps: 5, weight: 50 })

test("up and down with the focus kept, ticked-off sets go along, and it is saved in that order", async () => {
  const user = userEvent.setup()
  const onSave = vi.fn()
  render(<WorkoutForm initialDate="2026-12-30" initialType="push" initialExercises={[ex("Bench", 1), ex("Dips", 2), ex("Fly", 3)]} onSave={onSave} onCancel={() => {}} />)
  const list = within(screen.getByRole("region", { name: "Cviky v tréninku" }))
  await user.click(list.getByRole("button", { name: "Série 1 hotová, Fly" }))
  await user.click(list.getByRole("button", { name: "Posunout výš: Fly" }))
  await vi.waitFor(() => expect(document.activeElement).toBe(list.getByRole("button", { name: "Posunout výš: Fly" })))
  await user.keyboard("{Enter}")
  // The first one can't go higher, so the other button has the focus.
  expect(list.getByRole("button", { name: "Posunout výš: Fly" }).disabled).toBe(true)
  await vi.waitFor(() => expect(document.activeElement).toBe(list.getByRole("button", { name: "Posunout níž: Fly" })))
  list.getByRole("button", { name: "Série 2 hotová, Fly" })
  list.getByText("Fly: přesunuto na 1. místo")
  await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
  expect(onSave.mock.calls[0][0].exercises.map((e) => e.name)).toEqual(["Fly", "Bench", "Dips"])
})

test("a single exercise has nowhere to go", () => {
  render(<WorkoutForm initialDate="2026-12-30" initialType="push" initialExercises={[ex("Bench", 1)]} onSave={() => {}} onCancel={() => {}} />)
  expect(screen.queryByRole("button", { name: /^Posunout/ })).toBeNull()
})
