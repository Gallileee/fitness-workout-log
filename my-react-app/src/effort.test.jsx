// Repetitions in reserve in the whole app: asked after the last set, saved, and used next time.
import { beforeEach, expect, test, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import App from "./App"

// The form, not the summary that opens after saving.
const FORM = { name: /^(Nový|Upravit) trénink$/ }

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))
beforeEach(() => localStorage.setItem("user", '{"userId":"demo-user","email":"demo@example.com"}'))

const NAME = "Zercher Squat"
const plain = (element) => element.textContent.replaceAll("\u00a0", " ")

async function openForm(user) {
  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const form = within(screen.getByRole("dialog", FORM))
  await user.click(form.getByLabelText("Vlastní název cviku"))
  fireEvent.change(form.getByLabelText("Cvik"), { target: { value: NAME } })
  return form
}

test("asked once all sets are done, saved with the last one, and the next suggestion follows it", async () => {
  const user = userEvent.setup()
  render(<App />)
  await screen.findAllByText("Squat (Barbell Back)")
  let form = await openForm(user)
  fireEvent.change(form.getByLabelText("Opakování"), { target: { value: "8" } })
  fireEvent.change(form.getByLabelText("Váha (kg)"), { target: { value: "80" } })
  await user.click(form.getByRole("button", { name: "Přidat cvik" }))
  const question = () => form.queryByRole("radiogroup", { name: `Kolik opakování ještě zbývalo v poslední sérii, ${NAME}` })
  for (const i of [1, 2, 3]) {
    expect(question()).toBeNull()
    await user.click(form.getByRole("button", { name: `Série ${i} hotová, ${NAME}` }))
  }
  expect(within(question()).getByRole("radio", { name: /nevím/ }).checked).toBe(true)
  await user.click(within(question()).getByRole("radio", { name: "3" }))
  expect(within(question()).getByRole("radio", { name: "3" }).checked).toBe(true)
  form.getByText(`Všechny série hotové`) // the sets stay ticked off
  form.getByRole("button", { name: `Série 3, ${NAME}: 8×80 kg, v rezervě 3, hotová` })
  await user.click(form.getByRole("button", { name: "Uložit trénink" }))
  expect(plain((await screen.findAllByRole("button", { name: NAME }))[0].closest("li"))).toContain("3×8 · 80 kg, v rezervě 3")

  form = await openForm(user)
  expect(plain(form.getByText(/^Minule/).closest("p"))).toContain("3×8 · 80 kg, v rezervě 3")
  expect(plain(form.getByText("Návrh:").closest("p"))).toContain("3×8 · 82,5 kg (minule v rezervě 3 → přidej váhu)")
})

test("can be changed for one set, and taken back", async () => {
  const user = userEvent.setup()
  render(<App />)
  await screen.findAllByText("Squat (Barbell Back)")
  const form = await openForm(user)
  await user.click(form.getByRole("button", { name: "Přidat cvik" }))
  await user.click(form.getByRole("button", { name: /^Série 2, / }))
  const picker = () => within(form.getByRole("radiogroup", { name: `Opakování v rezervě, Série 2, ${NAME}` }))
  await user.click(picker().getByRole("radio", { name: "0" }))
  form.getByRole("button", { name: `Série 2, ${NAME}: 10×60 kg, na doraz` })
  await user.click(picker().getByRole("radio", { name: /nevím/ }))
  form.getByRole("button", { name: `Série 2, ${NAME}: 10×60 kg` })
  await user.click(form.getByLabelText("Rozcvičovací série", { selector: ".set-editor input" }))
  expect(form.queryByRole("radiogroup", { name: /^Opakování v rezervě/ })).toBeNull()
})
