// The app with the browser's copy of the account (lib/deviceCopy.js): opening with no signal, on the demo client.
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { supabase } from "./supabaseClient"
import App from "./App"
import { toIsoDate } from "./lib/adherence"

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))

const COPY_KEY = "fitness.deviceCopy.demo-user.workouts"
const copy = () => JSON.parse(localStorage.getItem(COPY_KEY))
const copies = () => Object.keys(localStorage).filter((key) => key.startsWith("fitness.deviceCopy."))
const accountRows = async () => (await supabase.from("workouts").select("*").eq("user_id", "demo-user")).data
const card = (text) => screen.getByText(text).closest("li")

async function open() {
  render(<App />)
  await screen.findAllByText("Squat (Barbell Back)", {}, { timeout: 5000 })
  return userEvent.setup()
}

function goOffline() {
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  const getSession = vi.spyOn(supabase.auth, "getSession").mockResolvedValue({
    data: { session: null },
    error: Object.assign(new Error("Failed to fetch"), { name: "AuthRetryableFetchError" }),
  })
  const listen = vi.spyOn(supabase.auth, "onAuthStateChange").mockImplementation((cb) => {
    cb("INITIAL_SESSION", null)
    return { data: { subscription: { unsubscribe() {} } } }
  })
  return function goOnline() {
    onLine.mockReturnValue(true)
    getSession.mockRestore()
    listen.mockRestore()
    window.dispatchEvent(new Event("online"))
  }
}

async function reopenOffline() {
  await waitFor(() => expect(copies()).toHaveLength(4))
  cleanup()
  const goOnline = goOffline()
  return { user: await open(), goOnline }
}

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  vi.spyOn(console, "warn").mockImplementation(() => {})
  await supabase.auth.signInWithPassword?.({ email: "demo@example.com", password: "demo" })
})
afterEach(() => vi.restoreAllMocks())

describe("opening with no signal after a visit online", () => {
  test("the history, Minule, templates and the lifter's own plan are there", async () => {
    let user = await open()
    await user.selectOptions(await screen.findByLabelText("Plán na Neděle"), "legs")
    await screen.findByText("Plán uložen.")
    const from = vi.spyOn(supabase, "from")
    ;({ user } = await reopenOffline())
    from.mockClear()

    const alert = await screen.findByText(/^Nejde se připojit\. Vidíš tréninky uložené v zařízení z \d+\. \d+\. ve? \d+:\d\d\./)
    expect(alert.closest("[role=alert]").className).not.toMatch(/alert-error/)
    expect(screen.getByLabelText("Plán na Neděle").value).toBe("legs")
    await waitFor(() => expect(screen.getByLabelText("Plán na Neděle").disabled).toBe(true))
    expect(screen.getByText(/Vidíš ten uložený v zařízení/)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog"))
    await user.selectOptions(form.getByLabelText("Šablona"), "Legs A (3 cviky)")
    await user.selectOptions(form.getByLabelText("Cvik"), "Squat (Barbell Back)")
    expect(form.getByText(/^Minule/).closest("p").textContent).toMatch(/4×5 · 107,5 kg/)
    expect(from).not.toHaveBeenCalled()
  })

  test("a saved workout is edited from the copy and sent later; one changed meanwhile asks", async () => {
    const { data } = await supabase
      .from("workouts")
      .insert(["mine", "contested"].map((note) => ({ user_id: "demo-user", date: toIsoDate(new Date()), type: "core", note, exercises: [{ id: 1, name: "Plank", sets: 3, reps: 10, weight: 0 }] })))
      .select()
    await open()
    const { user, goOnline } = await reopenOffline()
    for (const note of ["mine", "contested"]) {
      await user.click(within(card(note)).getByRole("button", { name: /^Upravit trénink/ }))
      await user.type(screen.getByLabelText("Poznámka"), " edited")
      await user.click(screen.getByRole("button", { name: "Uložit změny" }))
      await screen.findByText(`${note} edited`)
    }
    await supabase.from("workouts").update({ note: "newer" }).eq("id", data[1].id).eq("user_id", "demo-user").select()
    goOnline()

    await screen.findByText("Čeká na rozhodnutí", {}, { timeout: 5000 })
    const notes = Object.fromEntries((await accountRows()).map((w) => [w.id, w.note]))
    expect(notes[data[0].id]).toBe("mine edited")
    expect(notes[data[1].id]).toBe("newer")
    await waitFor(() => expect(copy().workouts.find((w) => w.id === data[0].id).note).toBe("mine edited"))
    expect(screen.queryByText(/^Nejde se připojit/)).toBeNull()
  })
})

test("a deleted workout leaves the copy as well", async () => {
  const user = await open()
  await waitFor(() => expect(copy()).toBeTruthy())
  const before = copy().workouts.length
  await user.click(screen.getAllByRole("button", { name: /^Smazat trénink/ })[0])
  await user.click(screen.getByRole("button", { name: "Smazat" }))
  await waitFor(() => expect(copy().workouts).toHaveLength(before - 1))
})

test("when only loading fails, a change that reaches the account is kept in the copy too", async () => {
  await open()
  await waitFor(() => expect(copies()).toHaveLength(4))
  const { at, workouts } = copy()
  cleanup()
  const original = supabase.from
  let failed = false
  vi.spyOn(supabase, "from").mockImplementation((table) => {
    const real = original(table)
    if (table !== "workouts" || failed) return real
    failed = true
    real.then = (resolve) => resolve({ data: null, error: { message: "boom" }, status: 500 })
    return real
  })
  const user = await open()
  const alert = await screen.findByText(/^Nepovedlo se načíst tréninky: boom\. Vidíš tréninky uložené v zařízení z /)
  expect(alert.closest("[role=alert]").className).toMatch(/alert-error/)
  await user.click(screen.getAllByRole("button", { name: /^Smazat trénink/ })[0])
  await user.click(screen.getByRole("button", { name: "Smazat" }))
  await waitFor(() => expect(copy().workouts).toHaveLength(workouts.length - 1))
  expect(copy().at).toBe(at)
})

test("a workout saved after a failed first load doesn't pass for the whole history", async () => {
  const original = supabase.from
  vi.spyOn(supabase, "from").mockImplementation((table) => {
    const real = original(table)
    if (table !== "workouts") return real
    const select = real.select
    // Loading fails, the write (upsert/insert, then select) works.
    let writing = false
    for (const method of ["insert", "upsert"]) {
      const write = real[method]
      if (write) real[method] = (...args) => ((writing = true), write.apply(real, args))
    }
    real.select = (...args) => {
      select.apply(real, args)
      if (!writing) real.then = (resolve) => resolve({ data: null, error: { message: "boom" }, status: 500 })
      return real
    }
    return real
  })
  render(<App />)
  const user = userEvent.setup()
  await screen.findByText("Nepovedlo se načíst tréninky: boom")
  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const form = within(screen.getByRole("dialog"))
  await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
  await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")
  await user.click(form.getByRole("button", { name: "Přidat cvik" }))
  await user.type(form.getByLabelText("Poznámka"), "first one")
  await user.click(form.getByRole("button", { name: "Uložit trénink" }))
  await screen.findByText("first one")
  expect(localStorage.getItem(COPY_KEY)).toBeNull()
})

test("another user sees nothing of the copy, and signing out removes all of them", async () => {
  localStorage.setItem(
    "fitness.deviceCopy.someone-else.workouts",
    JSON.stringify({ at: new Date().toISOString(), workouts: [{ id: "x", date: toIsoDate(new Date()), type: "push", exercises: [], note: "not yours" }] }),
  )
  const user = await open()
  expect(screen.queryByText("not yours")).toBeNull()
  await waitFor(() => expect(copies()).toHaveLength(5))
  await user.click(screen.getByRole("button", { name: "Nastavení" }))
  await user.click(screen.getByRole("button", { name: /Odhlásit/ }))
  await screen.findByLabelText("Heslo")
  expect(copies()).toEqual([])
})

test("records: marked in the history once, and the form says what beats them", async () => {
  const user = await open()
  await waitFor(() => expect(document.querySelectorAll(".loading-dot")).toHaveLength(0))
  const squats = screen.getAllByText("Squat (Barbell Back)", { selector: ".exercise-list .exercise-name" })
  expect(squats.map((el) => el.textContent.includes("Rekord"))).toEqual([true, ...squats.slice(1).map(() => false)])

  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const form = within(screen.getByRole("dialog"))
  await user.selectOptions(form.getByLabelText("Typ tréninku"), "legs")
  await user.selectOptions(form.getByLabelText("Cvik"), "Squat (Barbell Back)")
  expect(form.getByText("Rekord:").parentElement.textContent).toBe("Rekord: 107,5 kg (odhad 1RM 125,4 kg)")
  await user.clear(form.getByLabelText("Váha (kg)"))
  await user.type(form.getByLabelText("Váha (kg)"), "110")
  expect(form.getByText("Rekord:").parentElement.textContent).toBe("Rekord: 107,5 kg, nově 110 kg")
  await user.clear(form.getByLabelText("Váha (kg)"))
  await user.type(form.getByLabelText("Váha (kg)"), "107.5")
  await user.clear(form.getByLabelText("Opakování"))
  await user.type(form.getByLabelText("Opakování"), "6")
  expect(form.getByText("Rekord 1RM:").parentElement.textContent).toBe("Rekord 1RM: 125,4 kg, nově 129 kg")
  await user.click(form.getByRole("button", { name: "Přidat cvik" }))
  expect(form.getByText("Rekord 1RM", { selector: ".record-mark" })).toBeTruthy()
})
