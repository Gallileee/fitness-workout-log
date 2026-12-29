// The history of an exercise in the whole app: every place that opens it, and the form under it.
import { beforeEach, expect, test, vi } from "vitest"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { supabase } from "./supabaseClient"
import App from "./App"

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))

const SQUAT = "Squat (Barbell Back)"
const history = () => screen.queryByRole("dialog", { name: SQUAT })
let user
beforeEach(async () => {
  user = userEvent.setup()
  render(<App />)
  await screen.findAllByText(SQUAT)
})
const close = () => user.click(within(history()).getByRole("button", { name: "Zavřít historii" }))

test("opens from the workout list and from the records, over the whole log whatever the filter", async () => {
  await user.click(screen.getAllByRole("button", { name: SQUAT })[0])
  const all = within(history()).getByText(/^\d+ tréninků, první/).textContent
  await close()
  expect(history()).toBeNull()

  await user.click(screen.getByRole("tab", { name: "Osobní rekordy" }))
  await user.click(within(screen.getByRole("tabpanel")).getByRole("button", { name: SQUAT }))
  within(history()).getByText(all)
  await close()

  const twoWeeksAgo = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
  const before = screen.getAllByRole("button", { name: SQUAT }).length
  fireEvent.change(screen.getByLabelText("Od"), { target: { value: twoWeeksAgo } })
  const inList = screen.getAllByRole("button", { name: SQUAT })
  expect(inList.length).toBeLessThan(before)
  await user.click(inList[0])
  within(history()).getByText(all)
})

test("opens over the form, which keeps what was typed, also after Escape", async () => {
  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const form = within(screen.getByRole("dialog", { name: "Nový trénink" }))
  await user.type(form.getByLabelText("Poznámka"), "těžké")
  await user.click(form.getByLabelText("Vlastní název cviku"))
  await user.type(form.getByLabelText("Cvik"), SQUAT)
  await user.click(form.getByRole("button", { name: "Historie" }))
  expect(history()).toBeTruthy()

  // The browser closes the top dialog itself on Escape; the page's own handler must leave the form alone.
  await user.keyboard("{Escape}")
  expect(form.getByLabelText("Poznámka").value).toBe("těžké")
  await close()
  expect(form.getByLabelText("Cvik").value).toBe(SQUAT)

  await user.keyboard("{Escape}")
  expect(screen.queryByRole("dialog")).toBeNull()
})

// Last: it signs out of the demo account.
test("is closed after the session ends, also for whoever signs in next", async () => {
  await user.click(screen.getAllByRole("button", { name: SQUAT })[0])
  await act(() => supabase.auth.signOut())
  expect(history()).toBeNull()
  await user.type(screen.getByLabelText("Email"), "demo@example.com")
  await user.type(screen.getByLabelText("Heslo"), "demo-heslo")
  await user.click(screen.getByRole("button", { name: "Přihlásit se" }))
  await screen.findAllByText(SQUAT)
  expect(history()).toBeNull()
})
