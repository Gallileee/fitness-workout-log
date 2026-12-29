// The app opened with ?demo, on the same client the live demo uses.
import { beforeEach, expect, test, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import App from "./App"
import Login from "./components/Login"

vi.mock("./supabaseClient", () => import("./demo/publicDemo.js"))

const MINE = { user: '{"userId":"me","email":"me@example.com"}', preferences: '{"accent":"red"}', "fitness.installOffer": "x" }
beforeEach(() => {
  for (const [key, value] of Object.entries(MINE)) localStorage.setItem(key, value)
  window.history.replaceState(null, "", "/?demo")
  return () => window.history.replaceState(null, "", "/")
})

test("shows the filled app at once, says what it is, and leaves the visitor's own storage alone", async () => {
  const user = userEvent.setup()
  render(<App />)
  expect(screen.queryByLabelText("Heslo")).toBeNull()
  await screen.findAllByText("Squat (Barbell Back)")
  const note = within(screen.getByRole("note"))
  note.getByText(/vymyšlenými/)
  expect(note.getByRole("link", { name: "Přihlásit se" }).getAttribute("href")).toBe("/")

  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const form = within(screen.getByRole("dialog"))
  await user.type(form.getByLabelText("Poznámka"), "zkouška")
  await user.click(form.getByRole("button", { name: "Zavřít" }))
  await user.click(screen.getByRole("button", { name: "Nastavení" }))
  await user.click(screen.getByLabelText(/Modrá/))
  screen.getByRole("note")
  expect({ ...localStorage }).toEqual(MINE)
})

test("the settings end the demo instead of signing out, and don't offer an installation", async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole("button", { name: "Nastavení" }))
  expect(screen.getByRole("link", { name: "Ukončit ukázku" }).getAttribute("href")).toBe("/")
  expect(screen.queryByRole("button", { name: /Odhlásit/ })).toBeNull()
  expect(screen.queryByText("Aplikace na ploše")).toBeNull()
})

test("the sign-in page leads to the demo, and there is no note outside it", () => {
  window.history.replaceState(null, "", "/")
  render(<Login onLogin={() => {}} />)
  expect(screen.getByRole("link", { name: "Vyzkoušet s ukázkovými daty" }).getAttribute("href")).toBe("?demo")
  expect(screen.queryByRole("note")).toBeNull()
})
