// A goal in the whole app: set in the history of an exercise, seen in the chart and in the form.
import { beforeEach, expect, test, vi } from "vitest"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import App from "./App"
import { goalsKey, loadGoals } from "./lib/goals"

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))

const BENCH = "Bench Press (Barbell)" // eight weeks from 70 to 87.5 kg, 4×6
const plain = (element) => element.textContent.replaceAll("\u00a0", " ")

beforeEach(() => localStorage.setItem("user", '{"userId":"demo-user","email":"demo@example.com"}'))

async function openHistory() {
  const user = userEvent.setup()
  render(<App />)
  await user.click((await screen.findAllByRole("button", { name: BENCH }))[0])
  return { user, dialog: within(screen.getByRole("dialog", { name: BENCH })) }
}

test("set, changed and removed in the history, and kept in the browser", async () => {
  const { user, dialog } = await openHistory()
  await user.click(dialog.getByRole("button", { name: "Nastavit cíl" }))
  // Suggested: 5 % over the heaviest set, on whole plates.
  expect(dialog.getByLabelText("Váha (kg)").value).toBe("92.5")
  expect(document.activeElement).toBe(dialog.getByLabelText("Váha (kg)"))
  await user.clear(dialog.getByLabelText("Váha (kg)"))
  await user.type(dialog.getByLabelText("Váha (kg)"), "95{Enter}")
  dialog.getByRole("heading", { name: "Cíl: 95 kg na 6 opakování" })
  dialog.getByText(/Při současném tempu nejspíš mezi/)
  expect(loadGoals(localStorage, "demo-user")).toEqual({ "bench press (barbell)": { weight: 95, reps: 6 } })
  expect(dialog.getByText("cíl")).toBeTruthy() // the line in the chart

  await user.click(dialog.getByRole("button", { name: "Změnit cíl" }))
  await user.click(dialog.getByRole("button", { name: "Odebrat cíl" }))
  dialog.getByRole("heading", { name: "Cíl" })
  expect(dialog.queryByText("cíl")).toBeNull()
  expect(loadGoals(localStorage, "demo-user")).toEqual({})
})

test("a goal that can't be one says why and stays in the form", async () => {
  const { user, dialog } = await openHistory()
  await user.click(dialog.getByRole("button", { name: "Nastavit cíl" }))
  for (const [weight, reps] of [["", "5"], ["0", "5"], ["1001", "5"], ["100", "11"], ["100", "1.5"]]) {
    fireEvent.change(dialog.getByLabelText("Váha (kg)"), { target: { value: weight } })
    fireEvent.change(dialog.getByLabelText("Opakování"), { target: { value: reps } })
    await user.click(dialog.getByRole("button", { name: "Uložit cíl" }))
    expect(dialog.getByRole("alert").textContent).toBe("Zadej váhu do 1000 kg a 1 až 10 opakování.")
  }
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full") })
  fireEvent.change(dialog.getByLabelText("Opakování"), { target: { value: "5" } })
  await user.click(dialog.getByRole("button", { name: "Uložit cíl" }))
  expect(dialog.getByRole("alert").textContent).toContain("se nepovedlo uložit")
})

test("the form shows the goal until it is reached, and says when the typed set would do it", async () => {
  localStorage.setItem(goalsKey("demo-user"), '{"bench press (barbell)":{"weight":95,"reps":6},"squat (barbell back)":{"weight":80,"reps":5}}')
  const user = userEvent.setup()
  render(<App />)
  await screen.findAllByRole("button", { name: BENCH })
  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const form = within(screen.getByRole("dialog"))
  await user.click(form.getByLabelText("Vlastní název cviku"))
  fireEvent.change(form.getByLabelText("Cvik"), { target: { value: BENCH } })
  const row = () => plain(form.getByText("Cíl:").closest("p"))
  expect(row()).toBe("Cíl: 95 kg na 6 opakování")
  fireEvent.change(form.getByLabelText("Váha (kg)"), { target: { value: "95" } })
  fireEvent.change(form.getByLabelText("Opakování"), { target: { value: "6" } })
  expect(row()).toBe("Cíl: 95 kg na 6 opakování, tímhle ho splníš")
  await user.click(form.getByLabelText("Rozcvičovací série"))
  expect(row()).toBe("Cíl: 95 kg na 6 opakování")
  // The squat has been over 80 kg for weeks.
  fireEvent.change(form.getByLabelText("Cvik"), { target: { value: "Squat (Barbell Back)" } })
  form.getByText("Návrh:")
  expect(form.queryByText("Cíl:")).toBeNull()
})

test("a goal changed in another tab shows up here", async () => {
  render(<App />)
  await screen.findAllByRole("button", { name: BENCH })
  fireEvent.change(screen.getByLabelText("Cvik pro graf"), { target: { value: BENCH } })
  expect(screen.queryByText(/^Cíl: /)).toBeNull()
  localStorage.setItem(goalsKey("demo-user"), '{"bench press (barbell)":{"weight":80,"reps":5}}')
  act(() => void window.dispatchEvent(new StorageEvent("storage", { key: goalsKey("demo-user") })))
  screen.getByText("Cíl: 80 kg na 5 opakování")
  screen.getByText(/^Splněno /)
})
