import { afterEach, expect, test, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutSummary from "./WorkoutSummary"
import { summarizeWorkout } from "../lib/workoutSummary"

const ex = (name, sets, reps, weight) => ({ name, sets, reps, weight })
const LOG = [{ id: 1, date: "2026-12-21", type: "push", exercises: [ex("Bench", 3, 5, 100), ex("Dips", 3, 10, 0)] }]
const NOW = { id: 2, date: "2026-12-28", type: "push", exercises: [ex("Bench", 3, 5, 105), ex("Dips", 3, 9, 0), ex("Fly", 2, 12, 20)] }
const plain = (element) => element.textContent.replaceAll("\u00a0", " ")

function open(props) {
  const onClose = vi.fn()
  const summary = summarizeWorkout(NOW, LOG, { bench: { weight: 105, reps: 5 } })
  render(<WorkoutSummary workout={NOW} summary={summary} waiting={false} units="metric" onClose={onClose} {...props} />)
  return { user: userEvent.setup(), onClose, dialog: within(screen.getByRole("dialog", { name: "Trénink uložený" })) }
}
afterEach(() => {
  delete navigator.share
})

test("says what was better, the record and the goal, and nothing for a new exercise", () => {
  const { dialog } = open()
  const [bench, dips, fly] = dialog.getAllByRole("listitem").map(plain)
  expect(bench).toContain("lepší než minule")
  expect(bench).toContain("Minule (po 21. 12.): 3×5 · 100 kg")
  expect(bench).toContain("Rekord, dosud 100 kg")
  expect(bench).toContain("Splněný cíl: 105 kg na 5 opakování")
  expect(dips).toContain("slabší než minule")
  expect(fly).toBe("Fly2×12 · 20 kg")
  dialog.getByText("+37 % proti po 21. 12.")
  expect(dialog.queryByText(/odešle se/)).toBeNull()
})

test("says when it waits for a connection", () => {
  open({ waiting: true }).dialog.getByText(/odešle se, až bude připojení/)
})

test("is shared as text through the system, or copied where there is no such menu", async () => {
  const { user, dialog } = open()
  const text = "Push, po 28. 12.\nBench: 3×5 · 105 kg, rekord, splněný cíl\nDips: 3×9\nFly: 2×12 · 20 kg"
  await user.click(dialog.getByRole("button", { name: "Sdílet" }))
  expect(await navigator.clipboard.readText()).toBe(text)
  dialog.getByText("Zkopírováno.")

  navigator.share = vi.fn().mockRejectedValueOnce(Object.assign(new Error(), { name: "AbortError" })).mockRejectedValueOnce(new Error("no"))
  await user.click(dialog.getByRole("button", { name: "Sdílet" }))
  expect(navigator.share).toHaveBeenCalledWith({ text })
  expect(dialog.queryByText(/nepovedlo/)).toBeNull()
  await user.click(dialog.getByRole("button", { name: "Sdílet" }))
  dialog.getByText("Sdílet se nepovedlo.")
})

test("closes with the button it starts on", async () => {
  const { user, onClose } = open()
  expect(document.activeElement.textContent).toBe("Hotovo")
  await user.keyboard("{Enter}")
  expect(onClose).toHaveBeenCalled()
})
