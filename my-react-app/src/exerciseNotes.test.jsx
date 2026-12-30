// A note and a rest of one exercise in the whole app: written in its history, used in the form.
import { beforeEach, expect, test, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import App from "./App"

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))
const BENCH = "Bench Press (Barbell)"
beforeEach(() => localStorage.setItem("user", '{"userId":"demo-user","email":"demo@example.com"}'))

test("the note is at the exercise, and its sets start its own rest, others the general one", async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click((await screen.findAllByRole("button", { name: BENCH }))[0])
  const history = within(screen.getByRole("dialog", { name: BENCH }))
  await user.type(history.getByLabelText("Poznámka ke cviku"), "úzký úchop")
  await user.selectOptions(history.getByLabelText("Pauza u tohoto cviku"), "3:00")
  expect(history.getByLabelText("Poznámka ke cviku").value).toBe("úzký úchop")
  await user.click(history.getByRole("button", { name: "Zavřít historii" }))

  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const form = within(screen.getByRole("dialog"))
  const add = async (name) => {
    if (!form.getByLabelText("Vlastní název cviku").checked) await user.click(form.getByLabelText("Vlastní název cviku"))
    fireEvent.change(form.getByLabelText("Cvik"), { target: { value: name } })
  }
  await add(BENCH)
  form.getByText("úzký úchop")
  await user.click(form.getByRole("button", { name: "Přidat cvik" }))
  expect(form.getByRole("timer").textContent).toMatch(/^(3:00|2:59)$/)
  await add("Zercher Squat")
  expect(form.queryByText("úzký úchop")).toBeNull()
  await user.click(form.getByRole("button", { name: "Přidat cvik" }))
  expect(form.getByRole("timer").textContent).toMatch(/^1:(30|29)$/)
  await user.click(form.getByRole("button", { name: `Série 1 hotová, ${BENCH}` }))
  expect(form.getByRole("timer").textContent).toMatch(/^(3:00|2:59)$/)
})
