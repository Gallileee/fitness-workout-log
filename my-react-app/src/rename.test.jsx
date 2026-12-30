// Renaming an exercise in the whole app: what goes with the name besides the workouts.
import { beforeEach, expect, test, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import App from "./App"
import { supabase } from "./supabaseClient"
import { goalsKey, loadGoals } from "./lib/goals"

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))
const OLD = "Bench Press (Barbell)"
const NEW = "Flat Bench"

beforeEach(() => {
  localStorage.setItem("user", '{"userId":"demo-user","email":"demo@example.com"}')
  localStorage.setItem(goalsKey("demo-user"), '{"bench press (barbell)":{"weight":120,"reps":3}}')
  localStorage.setItem("preferences", '{"exerciseRepRanges":{"bench press (barbell)":"4-6"}}')
})

test("templates, the goal and the rep range go with it, and the dialog stays open under the new name", async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click((await screen.findAllByRole("button", { name: OLD }))[0])
  await user.click(screen.getByRole("button", { name: "Přejmenovat cvik" }))
  const field = screen.getByLabelText("Nový název cviku")
  // The same name is nothing to do.
  await user.click(screen.getByRole("button", { name: "Přejmenovat" }))
  expect(field.value).toBe(OLD)
  fireEvent.change(field, { target: { value: NEW } })
  screen.getByText("Změní se 8 tréninků, šablony i nastavení cviku.")
  await user.click(screen.getByRole("button", { name: "Přejmenovat" }))

  const dialog = within(await screen.findByRole("dialog", { name: NEW }))
  dialog.getByText("Hotovo, přejmenováno: 8 tréninků.")
  dialog.getByText(/^8 tréninků, první/)
  dialog.getByRole("heading", { name: "Cíl: 120 kg na 3 opakování" })
  expect(loadGoals(localStorage, "demo-user")).toEqual({ "flat bench": { weight: 120, reps: 3 } })
  await vi.waitFor(() => expect(JSON.parse(localStorage.getItem("preferences")).exerciseRepRanges).toEqual({ "flat bench": "4-6" }))
  const { data: templates } = await supabase.from("workout_templates").select("*")
  const names = templates.flatMap((item) => item.exercises.map((ex) => ex.name))
  expect(names).toContain(NEW)
  expect(names).not.toContain(OLD)
  expect(screen.queryAllByRole("button", { name: OLD })).toEqual([])
})

test("with no connection nothing is touched", async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click((await screen.findAllByRole("button", { name: "Squat (Barbell Back)" }))[0])
  await user.click(screen.getByRole("button", { name: "Přejmenovat cvik" }))
  fireEvent.change(screen.getByLabelText("Nový název cviku"), { target: { value: "Dřep" } })
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  await user.click(screen.getByRole("button", { name: "Přejmenovat" }))
  expect((await screen.findByRole("alert")).textContent).toBe("Přejmenovat se nepovedlo: není připojení")
  screen.getByRole("dialog", { name: "Squat (Barbell Back)" })
})
