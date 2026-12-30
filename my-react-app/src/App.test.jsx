// Whole-app tests: the real App and components, with the in-memory demo
// client (the same one `npm run demo` uses) instead of Supabase.
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { act, render, screen, within, waitFor, cleanup } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { supabase } from "./supabaseClient"
import App from "./App"
import { toIsoDate } from "./lib/adherence"
import { historyWeekOf } from "./lib/weeklyPlanStore"
import { SYNCED_KEY } from "./lib/exerciseMusclesStore"

// The form, not the summary that opens after saving.
const FORM = { name: /^(Nový|Upravit) trénink$/ }

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))

// A query builder whose every call fails like an unreachable server.
function failingQuery(message, status) {
  const builder = {}
  for (const method of ["select", "insert", "update", "upsert", "delete", "eq", "in", "order", "single", "maybeSingle"]) {
    builder[method] = () => builder
  }
  builder.then = (resolve) => resolve({ data: null, error: { message }, status })
  return builder
}

function failTable(table, message, status) {
  const original = supabase.from
  vi.spyOn(supabase, "from").mockImplementation((name) => (name === table ? failingQuery(message, status) : original(name)))
}

// The first query of `table` reads the data at once but answers only after release(),
// like a slow connection: changes made meanwhile aren't in its answer.
function delayFirstQuery(table) {
  let release
  const gate = new Promise((resolve) => (release = resolve))
  const original = supabase.from
  let delayed = false
  vi.spyOn(supabase, "from").mockImplementation((name) => {
    const real = original(name)
    if (name !== table || delayed) return real
    delayed = true
    const wrapper = {}
    for (const method of ["select", "eq", "order", "single", "maybeSingle"]) {
      wrapper[method] = (...args) => (real[method](...args), wrapper)
    }
    wrapper.then = (resolve, reject) => {
      const answer = Promise.resolve(real)
      return gate.then(() => answer).then(resolve, reject)
    }
    return wrapper
  })
  return release
}

// The demo account's hand-assigned muscles, as a map.
async function accountMuscles() {
  const { data } = await supabase.from("exercise_muscles").select("exercise_name, muscle").eq("user_id", "demo-user")
  return Object.fromEntries(data.map((r) => [r.exercise_name, r.muscle]))
}

const storedMuscles = () => JSON.parse(localStorage.getItem("preferences")).exerciseMuscles

// Logs a workout today with custom names the muscle rules don't know; returns its id.
async function logTodayWith(...names) {
  const exercises = names.map((name, i) => ({ id: 9000 + i, name, sets: 3, reps: 10, weight: 0 }))
  const { data } = await supabase
    .from("workouts")
    .insert({ user_id: "demo-user", date: toIsoDate(new Date()), type: "legs", note: "", exercises })
    .select()
    .single()
  return data.id
}

async function renderApp() {
  const user = userEvent.setup()
  render(<App />)
  // The demo account has sample workouts; wait until they are loaded. The first render in a
  // cold test worker can take over the default 1 s on a slow CI runner, so allow 5 s.
  await screen.findAllByText("Squat (Barbell Back)", {}, { timeout: 5000 })
  return user
}

async function fillNewWorkout(user, note) {
  await user.click(screen.getByRole("button", { name: "Nový trénink" }))
  const dialog = screen.getByRole("dialog", FORM)
  const form = within(dialog)
  // The form starts as today's planned workout; these tests pick their own date and type.
  await user.clear(form.getByLabelText("Datum"))
  await user.type(form.getByLabelText("Datum"), "2026-11-02")
  await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
  await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")
  await user.click(form.getByRole("button", { name: "Přidat cvik" }))
  await user.type(form.getByLabelText("Poznámka"), note)
  return form
}

describe("App", () => {
  beforeEach(() => {
    vi.spyOn(window, "alert").mockImplementation(() => {
      throw new Error("alert() should not be used")
    })
  })

  test("'Nový trénink' starts as today's planned workout, with last time's exercises", async () => {
    // A Friday at least a week ahead: the default plan has push on Fridays,
    // and no other test changes Friday or logs a workout on that date.
    const friday = new Date()
    friday.setDate(friday.getDate() + 7)
    while (friday.getDay() !== 5) friday.setDate(friday.getDate() + 1)
    friday.setHours(10, 0, 0, 0)
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(friday)
    try {
      const user = await renderApp()
      expect(screen.queryByRole("button", { name: /^Dnes/ })).toBeNull() // no separate shortcut
      await user.click(screen.getByRole("button", { name: "Nový trénink" }))

      const form = within(screen.getByRole("dialog", FORM))
      expect(form.getByLabelText("Datum").value).toBe(toIsoDate(friday))
      expect(form.getByLabelText("Typ tréninku").value).toBe("push")

      // The demo account's push days include bench press.
      await user.click(form.getByRole("button", { name: "Bench Press (Barbell)" }))
      expect(form.getByText(/Minule/)).toBeTruthy()
      await user.click(form.getByRole("button", { name: "Přidat cvik" }))
      await user.click(form.getByRole("button", { name: "Uložit trénink" }))

      expect(screen.queryByRole("dialog", FORM)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  test("adding an exercise starts the rest timer, which keeps running after the dialog closes", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    // The form starts as today's planned type, which depends on the weekday.
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
    await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")
    await user.click(form.getByRole("button", { name: "Přidat cvik" }))

    // Default setting: 1:30.
    expect(form.getByRole("timer").textContent).toMatch(/^1:(30|29)$/)

    await user.click(form.getByRole("button", { name: "Zrušit" }))
    expect(screen.queryByRole("dialog", FORM)).toBeNull()
    expect(screen.getByRole("timer").textContent).toMatch(/^1:(30|29|28)$/)

    await user.click(screen.getByRole("button", { name: "Zastavit pauzu" }))
    expect(screen.queryByRole("timer")).toBeNull()
  })

  test("a rep range chosen for one exercise is saved and used the next time", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    let form = within(screen.getByRole("dialog", FORM))
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
    await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")
    await user.selectOptions(form.getByLabelText("Rozsah pro tento cvik"), "4-6")
    expect(form.getByText("Návrh:").parentElement.textContent).toMatch(/horní hranice 4–6 → přidej váhu/)
    expect(JSON.parse(localStorage.getItem("preferences")).exerciseRepRanges).toEqual({ "bench press (barbell)": "4-6" })

    await user.click(form.getByRole("button", { name: "Zrušit" }))
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    form = within(screen.getByRole("dialog", FORM))
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
    await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(form.getByLabelText("Rozsah pro tento cvik").value).toBe("4-6")
  })

  test("a corrupt stored user doesn't crash the app", async () => {
    localStorage.setItem("user", "{not json")
    await renderApp() // the demo session signs the user in
    expect(screen.getByRole("button", { name: "Nový trénink" })).toBeTruthy()
  })

  test("the top bar has the rest timer; email and logout are in Settings", async () => {
    const user = await renderApp()
    expect(screen.queryByText("demo@example.com")).toBeNull()
    expect(screen.queryByRole("button", { name: "Odhlásit se" })).toBeNull()

    await user.click(screen.getByRole("button", { name: "Pauza 1:30" }))
    expect(screen.getByRole("timer").textContent).toMatch(/^1:(30|29)$/)
    await user.click(screen.getByRole("button", { name: "Zastavit pauzu" }))
    expect(screen.getByRole("button", { name: "Pauza 1:30" })).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    expect(screen.getByText("demo@example.com")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Odhlásit se" })).toBeTruthy()
  })

  test("a running rest is there after a reload, and signing out ends it", async () => {
    const first = await renderApp()
    await first.click(screen.getByRole("button", { name: "Pauza 1:30" }))
    cleanup()

    const user = await renderApp()
    expect(screen.getByRole("timer").textContent).toMatch(/^1:(30|2\d)$/)
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    await user.click(screen.getByRole("button", { name: "Odhlásit se" }))
    await waitFor(() => expect(localStorage.getItem("fitness.restTimer")).toBeNull())
    cleanup()
    const { supabase } = await import("./supabaseClient")
    await supabase.auth.signInWithPassword({})
  })

  test("with the notification on, a rest that ends in the background shows one", async () => {
    const shown = []
    function Notification(title, options) {
      shown.push({ title, options })
      this.close = () => {}
    }
    Notification.permission = "default"
    Notification.requestPermission = vi.fn(async () => (Notification.permission = "granted"))
    vi.stubGlobal("Notification", Notification)
    try {
      const user = await renderApp()
      await user.click(screen.getByRole("button", { name: "Nastavení" }))
      const group = screen.getByRole("radiogroup", { name: "Upozornit na konec pauzy" })
      await user.click(within(group).getByRole("radio", { name: "Zap." }))
      expect(Notification.requestPermission).toHaveBeenCalledOnce()
      await screen.findByText(/Zapnuto. Když budeš v jiné aplikaci/)
      expect(JSON.parse(localStorage.getItem("preferences")).restNotify).toBe("on")

      await user.click(screen.getByRole("button", { name: "Pauza 1:30" }))
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true })
      const now = Date.now()
      vi.spyOn(Date, "now").mockReturnValue(now + 91_000)
      await waitFor(() => expect(shown).toHaveLength(1))
      expect(shown[0]).toMatchObject({ title: "Pauza skončila", options: { tag: "rest-timer" } })
    } finally {
      delete document.visibilityState
      vi.unstubAllGlobals()
    }
  })

  test("without the notification setting, a rest that ends in the background shows none", async () => {
    const shown = []
    function Notification(title) {
      shown.push(title)
    }
    Notification.permission = "granted"
    vi.stubGlobal("Notification", Notification)
    try {
      const user = await renderApp()
      await user.click(screen.getByRole("button", { name: "Pauza 1:30" }))
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true })
      const now = Date.now()
      vi.spyOn(Date, "now").mockReturnValue(now + 91_000)
      await screen.findByText("Pauza skončila")
      expect(shown).toHaveLength(0)
    } finally {
      delete document.visibilityState
      vi.unstubAllGlobals()
    }
  })

  test("a font style and colour from Settings apply to the whole app", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    await user.click(screen.getByRole("radio", { name: /^Fantasy/ }))
    await user.click(screen.getByRole("radio", { name: "Oranžová" }))

    const shell = document.querySelector(".app-shell")
    expect(shell.dataset.font).toBe("fantasy")
    expect(shell.dataset.accent).toBe("orange")
    expect(JSON.parse(localStorage.getItem("preferences"))).toMatchObject({ font: "fantasy", accent: "orange" })
  })

  test("the weekly plan is the first tab and open by default, before the muscles and the records", async () => {
    await renderApp()
    const tabs = screen.getAllByRole("tab")
    expect(tabs.map((t) => t.textContent)).toEqual(["Týdenní plán", "Partie", "Osobní rekordy"])
    expect(tabs[0].getAttribute("aria-selected")).toBe("true")
    expect(screen.getByLabelText("Plán na Pondělí")).toBeTruthy()
  })

  test("the Partie tab counts this week's sets from the whole log, not the filtered history", async () => {
    const user = await renderApp()
    const chestSets = () => {
      const list = screen.getByRole("list", { name: /Série na partii, tento týden/ })
      const chest = within(list).getAllByRole("listitem").find((li) => li.textContent.startsWith("Hrudník"))
      return Number(chest.querySelector(".muscles-value").firstChild.textContent.replace(",", "."))
    }
    await user.click(screen.getByRole("tab", { name: "Partie" }))
    const before = chestSets()

    // Today's workout with 4 sets of bench press: 4 more for the chest.
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
    await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")
    await user.clear(form.getByLabelText("Série"))
    await user.type(form.getByLabelText("Série"), "4")
    await user.click(form.getByRole("button", { name: "Přidat cvik" }))
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect(chestSets()).toBe(before + 4)

    // Filtering the history to Legs leaves the weekly count alone.
    await user.selectOptions(screen.getByLabelText("Typ"), "legs")
    expect(chestSets()).toBe(before + 4)
  })

  test("a custom exercise assigned a muscle in the Partie tab counts there and is kept in the preferences", async () => {
    const user = await renderApp()
    const quadSets = () => {
      const list = screen.getByRole("list", { name: /Série na partii, tento týden/ })
      const quads = within(list).getAllByRole("listitem").find((li) => li.textContent.startsWith("Kvadricepsy"))
      return Number(quads.querySelector(".muscles-value").firstChild.textContent.replace(",", "."))
    }

    // Today: 3 sets of a name the rules don't know.
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "legs")
    await user.click(form.getByLabelText("Vlastní název cviku"))
    await user.type(form.getByLabelText("Cvik"), "Sled Push")
    await user.clear(form.getByLabelText("Série"))
    await user.type(form.getByLabelText("Série"), "3")
    await user.click(form.getByRole("button", { name: "Přidat cvik" }))
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())

    await user.click(screen.getByRole("tab", { name: "Partie" }))
    const before = quadSets()
    await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Sled Push" }), "quads")

    expect(quadSets()).toBe(before + 3)
    expect(JSON.parse(localStorage.getItem("preferences")).exerciseMuscles).toEqual({ "sled push": "quads" })
    // ...and in the account.
    await waitFor(async () => expect(await accountMuscles()).toEqual({ "sled push": "quads" }))
    await user.click(screen.getByRole("button", { name: "Zrušit přiřazení Sled Push" }))
    expect(quadSets()).toBe(before)
    expect(JSON.parse(localStorage.getItem("preferences")).exerciseMuscles).toEqual({})
    await waitFor(async () => expect(await accountMuscles()).toEqual({}))
  })

  describe("hand-assigned muscles in the account", () => {
    let workoutId = null
    afterEach(async () => {
      vi.restoreAllMocks()
      await supabase.from("exercise_muscles").delete().eq("user_id", "demo-user")
      if (workoutId !== null) await supabase.from("workouts").delete().eq("id", workoutId)
      workoutId = null
    })

    const manualText = () => screen.getByRole("list", { name: "Přiřazeno ručně" }).textContent

    test("the account's choices are loaded; the browser's earlier ones are uploaded once; sign-out clears them", async () => {
      workoutId = await logTodayWith("Prowler Push", "Yoke Walk", "Farmer Walk")
      await supabase.from("exercise_muscles").insert({ user_id: "demo-user", exercise_name: "prowler push", muscle: "glutes" })
      localStorage.setItem("preferences", JSON.stringify({ exerciseMuscles: { "prowler push": "quads", "yoke walk": "none" } }))
      // A stored user: the app starts with it and syncs again when the session confirms it (two syncs at once).
      localStorage.setItem("user", JSON.stringify({ userId: "demo-user", email: "demo@example.com" }))

      let user = await renderApp()
      await user.click(screen.getByRole("tab", { name: "Partie" }))
      // The account wins on Prowler Push; Yoke Walk, only in the browser, is uploaded.
      await waitFor(() => expect(manualText()).toContain("Prowler Push: Hýždě"))
      expect(manualText()).toContain("Yoke Walk: nepočítat")
      expect(await accountMuscles()).toEqual({ "prowler push": "glutes", "yoke walk": "none" })
      expect(storedMuscles()).toEqual({ "prowler push": "glutes", "yoke walk": "none" })
      expect(localStorage.getItem(SYNCED_KEY)).toBe("demo-user")

      // Later on this device, a choice only in the browser is not uploaded: the account is the source.
      cleanup()
      localStorage.setItem("preferences", JSON.stringify({ exerciseMuscles: { "farmer walk": "abs" } }))
      user = await renderApp()
      await waitFor(() => expect(storedMuscles()).toEqual({ "prowler push": "glutes", "yoke walk": "none" }))
      expect(await accountMuscles()).toEqual({ "prowler push": "glutes", "yoke walk": "none" })

      // Signing out takes the account's copy out of the browser.
      await user.click(screen.getByRole("button", { name: "Nastavení" }))
      await user.click(screen.getByRole("button", { name: "Odhlásit se" }))
      await waitFor(() => expect(storedMuscles()).toEqual({}))
      cleanup()
      await supabase.auth.signInWithPassword({})
    })

    test("a choice made while the account is loading survives the load", async () => {
      workoutId = await logTodayWith("Prowler Push")
      const release = delayFirstQuery("exercise_muscles")
      const user = await renderApp()
      await user.click(screen.getByRole("tab", { name: "Partie" }))
      await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Prowler Push" }), "quads")
      release()

      await waitFor(async () => expect(await accountMuscles()).toEqual({ "prowler push": "quads" }))
      await waitFor(() => expect(localStorage.getItem(SYNCED_KEY)).toBe("demo-user"))
      expect(manualText()).toContain("Prowler Push: Kvadricepsy")
      expect(storedMuscles()).toEqual({ "prowler push": "quads" })
    })

    test("without the table the browser's choices keep working and a warning is logged", async () => {
      workoutId = await logTodayWith("Prowler Push")
      localStorage.setItem("preferences", JSON.stringify({ exerciseMuscles: { "prowler push": "quads" } }))
      failTable("exercise_muscles", 'relation "public.exercise_muscles" does not exist')
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})

      const user = await renderApp()
      await user.click(screen.getByRole("tab", { name: "Partie" }))
      expect(manualText()).toContain("Prowler Push: Kvadricepsy")
      await waitFor(() =>
        expect(warn).toHaveBeenCalledWith("Přiřazené partie se nepovedlo načíst z účtu, zůstávají jen v prohlížeči:", expect.anything()),
      )
      await user.click(screen.getByRole("button", { name: "Zrušit přiřazení Prowler Push" }))
      expect(storedMuscles()).toEqual({})
      await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Prowler Push" }), "abs")
      expect(storedMuscles()).toEqual({ "prowler push": "abs" })
      // Nothing was tried against the missing table after the load, and the device isn't marked.
      expect(warn).toHaveBeenCalledTimes(1)
      expect(localStorage.getItem(SYNCED_KEY)).toBeNull()
    })

    test("a choice made while the account can't be reached is saved once the connection is back", async () => {
      workoutId = await logTodayWith("Prowler Push")
      localStorage.setItem(SYNCED_KEY, "demo-user")
      failTable("exercise_muscles", "Failed to fetch")
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
      const user = await renderApp()
      await user.click(screen.getByRole("tab", { name: "Partie" }))
      await waitFor(() => expect(warn).toHaveBeenCalled())
      await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Prowler Push" }), "quads")

      vi.mocked(supabase.from).mockRestore()
      window.dispatchEvent(new Event("online"))
      await waitFor(async () => expect(await accountMuscles()).toEqual({ "prowler push": "quads" }))
      expect(manualText()).toContain("Prowler Push: Kvadricepsy")
    })

    test("a save that fails is only warned about; the choice stays", async () => {
      workoutId = await logTodayWith("Prowler Push")
      const user = await renderApp()
      await user.click(screen.getByRole("tab", { name: "Partie" }))
      await waitFor(() => expect(localStorage.getItem(SYNCED_KEY)).toBe("demo-user"))
      failTable("exercise_muscles", "Failed to fetch")
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
      await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Prowler Push" }), "quads")
      await waitFor(() => expect(warn).toHaveBeenCalledWith("Přiřazení partie se do účtu neuložilo:", { message: "Failed to fetch" }))
      expect(manualText()).toContain("Prowler Push: Kvadricepsy")
      expect(storedMuscles()).toEqual({ "prowler push": "quads" })
    })
  })

  describe("keeping the screen on during a workout", () => {
    // A fake navigator.wakeLock that tracks whether a lock is held.
    function stubWakeLock() {
      const state = { held: 0, requests: 0 }
      const wakeLock = {
        request: vi.fn(async () => {
          state.requests++
          state.held++
          const sentinel = Object.assign(new EventTarget(), {
            released: false,
            release: async () => {
              if (sentinel.released) return
              sentinel.released = true
              state.held--
              sentinel.dispatchEvent(new Event("release"))
            },
          })
          return sentinel
        }),
      }
      Object.defineProperty(navigator, "wakeLock", { value: wakeLock, configurable: true })
      return state
    }

    afterEach(() => {
      delete navigator.wakeLock
    })

    test("holds the lock from opening the form until the saved workout's rest is over", async () => {
      localStorage.setItem("preferences", JSON.stringify({ keepAwake: "workout" }))
      const lock = stubWakeLock()
      const user = await renderApp()
      expect(lock.requests).toBe(0)

      const form = await fillNewWorkout(user, "Wake lock test") // adding the exercise starts a rest
      await waitFor(() => expect(lock.held).toBe(1))
      await user.click(form.getByRole("button", { name: "Uložit trénink" }))
      await screen.findByText("Wake lock test")
      expect(lock.held).toBe(1) // the rest is still running

      await user.click(screen.getByRole("button", { name: "Zastavit pauzu" }))
      await waitFor(() => expect(lock.held).toBe(0)) // saved: no grace period
      expect(lock.requests).toBe(1)
    })

    test("keeps the lock for a while after the form is closed without saving", async () => {
      localStorage.setItem("preferences", JSON.stringify({ keepAwake: "workout", restTimer: "off" }))
      const lock = stubWakeLock()
      const user = await renderApp()

      await user.click(screen.getByRole("button", { name: "Nový trénink" }))
      await waitFor(() => expect(lock.held).toBe(1))
      await user.click(within(screen.getByRole("dialog", FORM)).getByRole("button", { name: "Zavřít" }))
      expect(screen.queryByRole("dialog", FORM)).toBeNull()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(lock.held).toBe(1)
      expect(lock.requests).toBe(1) // never dropped and requested again
    })

    test("with 'Vyp.', opening a workout doesn't request a lock", async () => {
      const lock = stubWakeLock()
      const user = await renderApp()
      await user.click(screen.getByRole("button", { name: "Nový trénink" }))
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(lock.requests).toBe(0)
    })
  })

  test("a new workout appears in the list", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "Added by the app test")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))

    expect(screen.queryByRole("dialog", FORM)).toBeNull()
    expect(await screen.findByText("Added by the app test")).toBeTruthy()
  })

  test("a CSV import adds the new workouts to the list and skips those already there", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    // Today's date, so the workout is on the list's first page; exercise names no other test
    // uses, since the demo data is shared by the tests in this file.
    const today = toIsoDate(new Date())
    const csv = [
      "date,workout_type,exercise,sets,reps,weight_kg,note",
      `${today},push,CSV Test Press,4,6,90,Imported from CSV`,
      `${today},push,CSV Test Dips,3,10,0,Imported from CSV`,
    ].join("\r\n")
    const input = document.querySelector('input[type="file"]')
    await user.upload(input, new File([csv], "workouts.csv", { type: "text/csv" }))
    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    expect(await screen.findByText("Importováno: 1 trénink.")).toBeTruthy()

    // The same file again: nothing new.
    await user.upload(input, new File([csv], "workouts.csv", { type: "text/csv" }))
    expect(screen.getByText(/1 už máš, ty se přeskočí\. Nic nového k importu\./)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Přehled" }))
    expect(await screen.findByText("Imported from CSV")).toBeTruthy()
  })

  test("a workout saved as a template starts a new workout with its type and exercises", async () => {
    const user = await renderApp()
    // A legs day (other tests in this file add workouts to the shared demo data).
    const bookmark = screen
      .getAllByRole("button", { name: /jako šablonu$/ })
      .find((button) => within(button.closest("li")).queryByText("Legs"))
    await user.click(bookmark)
    const name = screen.getByLabelText("Název šablony")
    await user.clear(name)
    await user.type(name, "My Legs{Enter}")
    expect(await screen.findByText("Uloženo jako šablona „My Legs“. Najdeš ji v novém tréninku.")).toBeTruthy()

    // Saving again under the same name in other letters replaces it, keeping its spelling.
    await user.click(bookmark)
    await user.clear(screen.getByLabelText("Název šablony"))
    await user.type(screen.getByLabelText("Název šablony"), "MY LEGS{Enter}")
    expect(await screen.findByText("Uloženo jako šablona „My Legs“. Najdeš ji v novém tréninku.")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    const picker = form.getByLabelText("Šablona")
    expect([...picker.options].filter((o) => /^my legs/i.test(o.textContent))).toHaveLength(1)
    const option = [...picker.options].find((o) => o.textContent.startsWith("My Legs"))
    await user.selectOptions(picker, option.value)
    expect(form.getByLabelText("Typ tréninku").value).toBe("legs")
    expect(form.getByRole("group", { name: "Cviky ze šablony My Legs" })).toBeTruthy()

    // It is in Settings too, and can be deleted there.
    await user.click(form.getByRole("button", { name: "Zavřít" }))
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    await user.click(screen.getByRole("button", { name: "Smazat šablonu My Legs" }))
    await user.click(within(screen.getByRole("group", { name: "Smazat šablonu My Legs?" })).getByRole("button", { name: "Smazat" }))
    await waitFor(() => expect(screen.queryByRole("button", { name: "Smazat šablonu My Legs" })).toBeNull())
  })

  test("the last import can be undone in Settings, also after deleting one of its workouts", async () => {
    localStorage.clear()
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    const today = toIsoDate(new Date())
    const csv = [
      "date,workout_type,exercise,sets,reps,weight_kg,note",
      `${today},core,Undo Test Plank,3,1,0,Undo A`,
      `${today},core,Undo Test Crunch,3,20,0,Undo B`,
      `${today},core,Undo Test Twist,3,20,0,Undo C`,
    ].join("\r\n")
    await user.upload(document.querySelector('input[type="file"]'), new File([csv], "undo.csv", { type: "text/csv" }))
    await user.click(screen.getByRole("button", { name: "Importovat 3 tréninky" }))
    expect(await screen.findByText(/^Poslední import: undo\.csv, .* – 3 tréninky\.$/)).toBeTruthy()
    // Kept in the browser, so it can still be undone after a reload.
    const stored = () => Object.keys(localStorage).filter((key) => key.startsWith("fitness.lastImport."))
    expect(stored()).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(stored()[0]))).toMatchObject({ fileName: "undo.csv", ids: expect.any(Array) })
    expect(JSON.parse(localStorage.getItem(stored()[0])).ids).toHaveLength(3)

    // Delete one of them by hand: the undo is then for the other two.
    await user.click(screen.getByRole("button", { name: "Přehled" }))
    const card = screen.getByText("Undo B").closest("li")
    await user.click(within(card).getByRole("button", { name: /^Smazat trénink/ }))
    await user.click(within(card).getByRole("button", { name: "Smazat" }))
    await waitFor(() => expect(screen.queryByText("Undo B")).toBeNull())

    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    expect(screen.getByText(/^Poslední import: undo\.csv, .* – 2 tréninky\.$/)).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Vrátit import" }))
    await user.click(within(screen.getByRole("group", { name: "Potvrzení vrácení importu" })).getByRole("button", { name: "Smazat" }))
    expect(await screen.findByText("Import vrácen: smazáno 2 tréninky.")).toBeTruthy()
    expect(stored()).toHaveLength(0)

    await user.click(screen.getByRole("button", { name: "Přehled" }))
    expect(screen.queryByText("Undo A")).toBeNull()
    expect(screen.queryByText("Undo C")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    expect(screen.queryByRole("button", { name: "Vrátit import" })).toBeNull()
  })

  test("a failed undo keeps the workouts and the offer", async () => {
    localStorage.clear()
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    const csv = ["date,workout_type,exercise,sets,reps,weight_kg,note", `${toIsoDate(new Date())},core,Undo Fail Plank,3,1,0,Undo F`].join("\r\n")
    await user.upload(document.querySelector('input[type="file"]'), new File([csv], "fail.csv", { type: "text/csv" }))
    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    await screen.findByText(/^Poslední import: fail\.csv/)

    failTable("workouts", "Failed to fetch")
    await user.click(screen.getByRole("button", { name: "Vrátit import" }))
    await user.click(within(screen.getByRole("group", { name: "Potvrzení vrácení importu" })).getByRole("button", { name: "Smazat" }))
    expect((await screen.findByRole("alert")).textContent).toBe("Import se nepodařilo vrátit: Failed to fetch")
    vi.mocked(supabase.from).mockRestore()
    expect(screen.getByText(/^Poslední import: fail\.csv, .* – 1 trénink\.$/)).toBeTruthy()
  })

  test("when the templates table is missing, the app works and Settings says so", async () => {
    failTable("workout_templates", 'relation "workout_templates" does not exist')
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    expect(within(screen.getByRole("dialog", FORM)).queryByLabelText("Šablona")).toBeNull()
    await user.click(within(screen.getByRole("dialog", FORM)).getByRole("button", { name: "Zavřít" }))
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    expect(screen.getByText(/Šablony teď nejdou načíst ani uložit/)).toBeTruthy()
  })

  test("when saving fails, the form stays open with the error and the entered data", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "Must not get lost")
    // A refusal from the server (a lost connection queues the workout instead, see below).
    failTable("workouts", "Server error 500")

    await user.click(form.getByRole("button", { name: "Uložit trénink" }))

    expect(screen.getByRole("dialog", FORM)).toBeTruthy()
    expect((await form.findByRole("alert")).textContent).toContain("Server error 500")
    expect(form.getByLabelText("Poznámka").value).toBe("Must not get lost")
    expect(form.getByText("Cviky v tréninku (1)")).toBeTruthy()

    // Once the server works again, saving the same form works.
    vi.mocked(supabase.from).mockRestore()
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    expect(screen.queryByRole("dialog", FORM)).toBeNull()
    expect(await screen.findByText("Must not get lost")).toBeTruthy()
  })

  test("deleting asks inside the card, not with confirm()", async () => {
    vi.spyOn(window, "confirm").mockImplementation(() => {
      throw new Error("confirm() should not be used")
    })
    const user = await renderApp()
    const form = await fillNewWorkout(user, "Delete me")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    const card = (await screen.findByText("Delete me")).closest("li")

    await user.click(within(card).getByRole("button", { name: /^Smazat trénink/ }))
    await user.click(within(card).getByRole("button", { name: "Zrušit" }))
    expect(screen.getByText("Delete me")).toBeTruthy()

    await user.click(within(card).getByRole("button", { name: /^Smazat trénink/ }))
    await user.click(within(card).getByRole("button", { name: "Smazat" }))
    await waitFor(() => expect(screen.queryByText("Delete me")).toBeNull())
  })

  test("when deleting fails, the workout stays with the error in its card", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "Cannot delete me")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    const card = (await screen.findByText("Cannot delete me")).closest("li")

    failTable("workouts", "permission denied", 403)
    await user.click(within(card).getByRole("button", { name: /^Smazat trénink/ }))
    await user.click(within(card).getByRole("button", { name: "Smazat" }))

    expect((await within(card).findByRole("alert")).textContent).toBe("Nepovedlo se smazat trénink: permission denied")
    expect(screen.getByText("Cannot delete me")).toBeTruthy()

    // Once the server allows it, deleting works.
    vi.mocked(supabase.from).mockRestore()
    await user.click(within(card).getByRole("button", { name: /^Smazat trénink/ }))
    await user.click(within(card).getByRole("button", { name: "Smazat" }))
    await waitFor(() => expect(screen.queryByText("Cannot delete me")).toBeNull())
  })

  test("when loading fails, the list says so and 'Zkusit znovu' loads again", async () => {
    failTable("workouts", "Failed to fetch")
    const user = userEvent.setup()
    render(<App />)

    const error = await screen.findByText(/^Nejde se připojit/, {}, { timeout: 5000 })
    expect(error.closest('[role="alert"]')).toBeTruthy()
    expect(screen.getByText("Tréninky se nenačetly.")).toBeTruthy()
    expect(screen.queryByText(/Přidej první/)).toBeNull()

    vi.mocked(supabase.from).mockRestore()
    await user.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect((await screen.findAllByText("Squat (Barbell Back)", {}, { timeout: 5000 })).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^Nejde se připojit/)).toBeNull()
  })

  test("the workout form shows last time's numbers from the user's history", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "legs")
    await user.selectOptions(form.getByLabelText("Cvik"), "Squat (Barbell Back)")

    // The demo account squats 4×5 every week.
    expect(form.getByText(/Minule/).parentElement.textContent).toMatch(/4×5 · \d/)
    expect(form.getByLabelText("Série").value).toBe("4")
    expect(form.getByLabelText("Opakování").value).toBe("5")
  })

  test("the rep range from Settings drives the overload suggestion", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    await user.click(screen.getByRole("radio", { name: "4–6" }))

    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    // The form starts as today's planned type, which depends on the weekday.
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
    await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")

    // The demo account's last bench was 4×6 · 87,5 kg: the top of 4–6, so add weight.
    expect(form.getByText("Návrh:").parentElement.textContent).toMatch(/4×4 · 90 kg \(horní hranice 4–6/)
  })

  test("changing the weekly plan saves it", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("tab", { name: "Týdenní plán" }))
    await user.selectOptions(screen.getByLabelText("Plán na Pondělí"), "core")

    expect(await screen.findByText("Plán uložen.")).toBeTruthy()
    const { data } = await supabase.from("weekly_plans").select("days").eq("user_id", "demo-user").maybeSingle()
    expect(data.days[0]).toBe("core")
  })

  test("a plan change is also filed as this week's plan in the history", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("tab", { name: "Týdenní plán" }))
    await user.selectOptions(screen.getByLabelText("Plán na Středa"), "fullbody")

    expect(await screen.findByText("Plán uložen.")).toBeTruthy()
    const { data } = await supabase
      .from("weekly_plan_history")
      .select("week_start, days")
      .eq("user_id", "demo-user")
      .eq("week_start", historyWeekOf())
    expect(data).toHaveLength(1)
    expect(data[0].days[2]).toBe("fullbody")
    // The demo history's older weeks (a three-day plan) are still measured by it.
    expect(screen.getByText(/podle plánu, který tehdy platil/)).toBeTruthy()
  })

  test("without the history table the plan still loads, saves and is measured", async () => {
    failTable("weekly_plan_history", 'relation "public.weekly_plan_history" does not exist')
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const user = await renderApp()
    await user.click(screen.getByRole("tab", { name: "Týdenní plán" }))
    expect(screen.getByText(/podle současného plánu/)).toBeTruthy()

    await user.selectOptions(screen.getByLabelText("Plán na Čtvrtek"), "core")
    expect(await screen.findByText("Plán uložen.")).toBeTruthy()
    expect(warn).toHaveBeenCalledWith("Historii plánu se nepovedlo načíst:", expect.anything())
    expect(warn).toHaveBeenCalledWith("Historie plánu se neuložila:", expect.anything())
  })

  test("a failed plan save is shown in the plan card", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("tab", { name: "Týdenní plán" }))
    failTable("weekly_plans", "permission denied")
    await user.selectOptions(screen.getByLabelText("Plán na Úterý"), "legs")

    expect((await screen.findByText(/Plán se nepovedlo uložit/)).textContent).toContain("permission denied")
    // The change stays on screen even though it wasn't saved.
    expect(screen.getByLabelText("Plán na Úterý").value).toBe("legs")
  })
})

describe("App on a phone (gym mode)", () => {
  beforeEach(() => {
    localStorage.setItem("preferences", JSON.stringify({ layout: "mobile" }))
  })

  test("the overview shows only the rest timer and today's workout", async () => {
    const user = await renderAppMobile()
    expect(screen.getByRole("region", { name: "Pauza" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Dnes" })).toBeTruthy()
    for (const gone of ["Souhrn", "Vývoj odhadu 1RM", "Osobní rekordy", "Týdenní plán", "Poslední tréninky"]) {
      expect(screen.queryByRole("heading", { name: gone })).toBeNull()
    }

    await user.click(screen.getByRole("button", { name: "Spustit 1:30" }))
    expect(screen.getByRole("timer").textContent).toMatch(/^1:(30|29)$/)
    // Only the big timer on the overview, not a second one in the app bar.
    expect(screen.getAllByRole("timer")).toHaveLength(1)
    await user.click(screen.getByRole("button", { name: "Zastavit" }))
    await user.click(screen.getByRole("button", { name: "2:00" }))
    expect(screen.getByRole("timer").textContent).toMatch(/^(2:00|1:59)$/)
    await user.click(screen.getByRole("button", { name: "Zastavit" }))
  })

  test("before the first exercise, the Dnes card starts today's workout and the timer steps back", async () => {
    // A Friday two weeks ahead (push in the default plan); no other test logs a workout then.
    const friday = new Date()
    friday.setDate(friday.getDate() + 14)
    while (friday.getDay() !== 5) friday.setDate(friday.getDate() + 1)
    friday.setHours(10, 0, 0, 0)
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(friday)
    try {
      const user = await renderAppMobile()
      expect(screen.getByText(/^Minule \(/)).toBeTruthy()
      expect(screen.getByRole("button", { name: "Spustit 1:30" }).className).toContain("btn-secondary")

      await user.click(screen.getByRole("button", { name: "Začít Push" }))
      const form = within(screen.getByRole("dialog", FORM))
      expect(form.getByLabelText("Datum").value).toBe(toIsoDate(friday))
      expect(form.getByLabelText("Typ tréninku").value).toBe("push")
      expect(form.getByRole("button", { name: "Bench Press (Barbell)" })).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  test("summary, 1RM, sets per muscle and records are under Tréninky → Pokrok", async () => {
    const user = await renderAppMobile()
    await user.click(screen.getByRole("button", { name: "Tréninky" }))
    expect(screen.queryByRole("heading", { name: "Osobní rekordy" })).toBeNull()

    await user.click(screen.getByRole("radio", { name: "Pokrok" }))
    expect(screen.getByRole("heading", { name: "Vývoj odhadu 1RM" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Osobní rekordy" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Série na partie" })).toBeTruthy()
    expect(screen.getByText("Objem za 7 dní")).toBeTruthy()
  })
})

async function renderAppMobile() {
  const user = userEvent.setup()
  render(<App />)
  // The demo account's workouts are loaded once the Dnes card is there and the data has arrived.
  await screen.findByRole("heading", { name: "Dnes" })
  await new Promise((r) => setTimeout(r, 0))
  return user
}

describe("an unsaved new workout (draft)", () => {
  const DRAFT_KEY = "fitness.workoutDraft.demo-user"

  async function startDraft(user, note = "tab dropped") {
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    await user.selectOptions(form.getByLabelText("Typ tréninku"), "push")
    await user.selectOptions(form.getByLabelText("Cvik"), "Bench Press (Barbell)")
    await user.click(form.getByRole("button", { name: "Přidat cvik" }))
    await user.type(form.getByLabelText("Poznámka"), note)
    return form
  }

  test("is kept in the browser and comes back after a reload", async () => {
    let user = await renderApp()
    await startDraft(user)
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY))).toMatchObject({ type: "push", note: "tab dropped" })

    cleanup() // the tab is gone; localStorage stays
    user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    expect(form.getByRole("status").textContent).toMatch(/^Neuložený trénink z \d+\. \d+\. ve? \d+:\d{2} je zpátky\./)
    expect(within(form.getByRole("region", { name: "Cviky v tréninku" })).getByText("Bench Press (Barbell)")).toBeTruthy()
    expect(form.getByLabelText("Poznámka").value).toBe("tab dropped")
    expect(form.getByLabelText("Typ tréninku").value).toBe("push")

    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    expect(screen.queryByRole("dialog", FORM)).toBeNull()
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  test("ticked off sets come back after a reload, start the rest, and aren't saved with the workout", async () => {
    let user = await renderApp()
    const form = await startDraft(user)
    await user.click(form.getByRole("button", { name: "Zastavit pauzu" })) // the one from adding the exercise
    await user.click(form.getByRole("button", { name: /^Série 1 hotová/ }))
    expect(form.getByRole("timer")).toBeTruthy()

    cleanup()
    const insert = vi.spyOn(Storage.prototype, "setItem")
    user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    await user.click(screen.getByRole("button", { name: /^Série 2 hotová/ }))
    await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
    const copies = insert.mock.calls.filter(([key]) => key.startsWith("fitness.deviceCopy."))
    insert.mockRestore()
    expect(copies.some(([, value]) => value.includes("tab dropped"))).toBe(true)
    expect(copies.some(([, value]) => value.includes('"done"'))).toBe(false)
  })

  test("turning the phone into the other layout keeps the open form as it is", async () => {
    let narrow = true
    const listeners = new Set()
    const matchMedia = vi.spyOn(window, "matchMedia").mockImplementation(() => ({
      get matches() {
        return narrow
      },
      addEventListener: (_type, fn) => listeners.add(fn),
      removeEventListener: (_type, fn) => listeners.delete(fn),
    }))
    try {
      const user = await renderAppMobile()
      await startDraft(user)
      await user.click(screen.getByRole("button", { name: /^Série 1 hotová/ }))
      act(() => {
        narrow = false
        listeners.forEach((fn) => fn())
      })
      expect(document.querySelector(".app-shell").dataset.layout).toBe("desktop")
      expect(screen.getByLabelText("Poznámka").value).toBe("tab dropped")
      expect(screen.getByRole("button", { name: /^Série 2 hotová/ })).toBeTruthy()
    } finally {
      matchMedia.mockRestore()
    }
  })

  test("survives closing the dialog, and Zahodit starts today's workout again", async () => {
    const user = await renderApp()
    let form = await startDraft(user)
    await user.click(form.getByRole("button", { name: "Zrušit" }))
    expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull()

    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    form = within(screen.getByRole("dialog", FORM))
    expect(form.getByLabelText("Poznámka").value).toBe("tab dropped")
    await user.click(form.getByRole("button", { name: "Zahodit" }))

    form = within(screen.getByRole("dialog", FORM))
    expect(form.queryByRole("status")).toBeNull()
    expect(form.getByText("Zatím žádný cvik.")).toBeTruthy()
    expect(form.getByLabelText("Poznámka").value).toBe("")
    expect(form.getByLabelText("Datum").value).toBe(toIsoDate(new Date()))
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
    // The fresh form is the focus target, so a keyboard user isn't left on a removed button.
    expect(screen.getByRole("dialog", FORM).contains(document.activeElement)).toBe(true)
  })

  test("a failed save keeps the draft", async () => {
    const user = await renderApp()
    const form = await startDraft(user)
    failTable("workouts", "offline")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    expect(form.getByRole("alert").textContent).toMatch(/offline/)
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY)).note).toBe("tab dropped")
  })

  test("editing a saved workout neither reads nor writes the draft", async () => {
    const user = await renderApp()
    await startDraft(user, "my draft")
    await user.click(within(screen.getByRole("dialog", FORM)).getByRole("button", { name: "Zrušit" }))
    const before = localStorage.getItem(DRAFT_KEY)

    await user.click(screen.getAllByRole("button", { name: /^Upravit trénink/ })[0])
    const form = within(screen.getByRole("dialog", FORM))
    expect(form.queryByRole("status")).toBeNull()
    expect(form.getByLabelText("Poznámka").value).not.toBe("my draft")
    await user.type(form.getByLabelText("Poznámka"), " edited")
    expect(localStorage.getItem(DRAFT_KEY)).toBe(before)
  })

  test("opening the form writes nothing until something changes", async () => {
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  test("reopening a restored draft doesn't rewrite it (its time stays)", async () => {
    const stored = JSON.stringify({
      date: "2026-12-01",
      type: "legs",
      exercises: [{ id: 1, name: "Squat (Barbell Back)", sets: 5, reps: 5, weight: 100 }],
      note: "",
      savedAt: "2026-12-01T09:30:00.000Z",
    })
    localStorage.setItem(DRAFT_KEY, stored)
    const user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    const form = within(screen.getByRole("dialog", FORM))
    expect(form.getByLabelText("Datum").value).toBe("2026-12-01")
    expect(form.getByLabelText("Typ tréninku").value).toBe("legs")
    expect(localStorage.getItem(DRAFT_KEY)).toBe(stored)
  })
})

describe("saving a new workout with no connection", () => {
  const QUEUE_KEY = "fitness.pendingWorkouts.demo-user"
  const queued = () => JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]")

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function saveOffline(user, note) {
    const form = await fillNewWorkout(user, note)
    failTable("workouts", "TypeError: Failed to fetch")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    return form
  }

  async function serverRows(note) {
    const { data } = await supabase.from("workouts").select("*").eq("user_id", "demo-user")
    return data.filter((w) => w.note === note)
  }

  test("queues it, closes the dialog, clears the draft and lists it as waiting", async () => {
    const user = await renderApp()
    await saveOffline(user, "no signal 1")
    expect(screen.queryByRole("dialog", FORM)).toBeNull()
    expect(localStorage.getItem("fitness.workoutDraft.demo-user")).toBeNull()
    expect(queued()).toHaveLength(1)
    expect(queued()[0]).toMatchObject({ date: "2026-11-02", type: "push", note: "no signal 1" })
    expect(queued()[0].id).toMatch(/^[0-9a-f-]{36}$/)

    expect(screen.getByText("1 trénink čeká na připojení.")).toBeTruthy()
    const card = screen.getByText("Čeká na připojení").closest("li")
    expect(within(card).getByRole("button", { name: /^Upravit trénink/ })).toBeTruthy()
    expect(within(card).getByRole("button", { name: /^Smazat trénink/ })).toBeTruthy()
    expect(within(card).queryByRole("button", { name: /jako šablonu$/ })).toBeNull()
  })

  test("stays listed after a reload, and is sent once when the connection is back", async () => {
    let user = await renderApp()
    await saveOffline(user, "no signal 2")
    const id = queued()[0].id

    cleanup() // the tab is gone, the queue stays
    vi.restoreAllMocks()
    // Back with the list loaded, but the browser still says it's offline: nothing is sent.
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    await renderApp()
    expect(await screen.findByText("1 trénink čeká na připojení.")).toBeTruthy()
    expect(screen.getByText("Čeká na připojení")).toBeTruthy()
    expect(await serverRows("no signal 2")).toEqual([])

    onLine.mockReturnValue(true)
    window.dispatchEvent(new Event("online"))
    await waitFor(() => expect(screen.queryByText("Čeká na připojení")).toBeNull())
    expect(screen.queryByText(/čeká na připojení\./)).toBeNull()
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull()
    const rows = await serverRows("no signal 2")
    expect(rows.map((w) => w.id)).toEqual([id])
  })

  test("a workout that reached the server before the answer was lost isn't saved twice", async () => {
    const user = await renderApp()
    await saveOffline(user, "no signal 3")
    const [item] = queued()
    // The request did arrive; only its answer was lost.
    await supabase.from("workouts").insert({ ...item, user_id: "demo-user" })

    vi.restoreAllMocks()
    await user.click(screen.getByRole("button", { name: "Odeslat teď" }))
    await waitFor(() => expect(localStorage.getItem(QUEUE_KEY)).toBeNull())
    expect(await serverRows("no signal 3")).toHaveLength(1)
    expect(screen.getAllByText("no signal 3")).toHaveLength(1)
  })

  test("a send the server refuses stays queued and says why", async () => {
    const user = await renderApp()
    await saveOffline(user, "no signal 4")
    vi.restoreAllMocks()
    failTable("workouts", "new row violates row-level security policy")
    await user.click(screen.getByRole("button", { name: "Odeslat teď" }))
    expect((await screen.findByRole("alert")).textContent).toMatch(/row-level security/)
    expect(queued()).toHaveLength(1)
    expect(screen.getByText("Čeká na připojení")).toBeTruthy()
  })

  // Refuses the rows `refuse` picks, like a check constraint; the rest reach the demo server.
  function refuseRows(refuse) {
    const original = supabase.from
    vi.spyOn(supabase, "from").mockImplementation((name) => {
      const real = original(name)
      if (name !== "workouts") return real
      const { upsert } = real
      real.upsert = (row, options) => (refuse(row) ? failingQuery("check constraint failed", 400) : upsert(row, options))
      return real
    })
  }

  test("a refused workout doesn't hold up the others, and can be thrown away", async () => {
    const bad = "00000000-0000-4000-8000-000000000011"
    const good = "00000000-0000-4000-8000-000000000012"
    localStorage.setItem(QUEUE_KEY, JSON.stringify([queuedItem(good, "good one"), queuedItem(bad, "bad one")]))
    refuseRows((row) => row.id === bad)
    const user = await renderApp()

    expect(await screen.findByText("1 trénink server odmítl.")).toBeTruthy()
    await waitFor(() => expect(queued().map((w) => w.id)).toEqual([bad]))
    expect(await serverRows("good one")).toHaveLength(1)
    const card = within(screen.getByText("bad one").closest(".workout-card"))
    expect(card.getByText("Server ho odmítl")).toBeTruthy()
    expect(card.getByText("Důvod: check constraint failed")).toBeTruthy()

    // It asks first; cancelling keeps it.
    await user.click(card.getByRole("button", { name: /^Zahodit trénink/ }))
    await user.click(card.getByRole("button", { name: "Zrušit" }))
    expect(queued()).toHaveLength(1)
    await user.click(card.getByRole("button", { name: /^Zahodit trénink/ }))
    await user.click(card.getByRole("button", { name: "Zahodit" }))
    await waitFor(() => expect(screen.queryByText("bad one")).toBeNull())
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull()
    expect(screen.queryByText(/server odmítl/)).toBeNull()
  })

  test("a refusal is still shown after a reload with no connection", async () => {
    const id = "00000000-0000-4000-8000-000000000013"
    localStorage.setItem(QUEUE_KEY, JSON.stringify([{ ...queuedItem(id, "refused before"), refusal: "too heavy" }]))
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    await renderApp()
    expect(screen.getByText("Důvod: too heavy")).toBeTruthy()
    expect(screen.getByRole("button", { name: /^Zahodit trénink/ })).toBeTruthy()
  })

  test("an expired sign-in isn't blamed on the workout", async () => {
    const user = await renderApp()
    await saveOffline(user, "no signal 5")
    vi.restoreAllMocks()
    failTable("workouts", "JWT expired", 401)
    await user.click(screen.getByRole("button", { name: "Odeslat teď" }))
    expect((await screen.findByRole("alert")).textContent).toMatch(/JWT expired/)
    expect(queued()[0]).not.toHaveProperty("refusal")
    expect(screen.queryByRole("button", { name: /^Zahodit trénink/ })).toBeNull()
  })

  test("an error from the server (not the connection) keeps today's behaviour", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "refused")
    failTable("workouts", "value too long")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    expect(form.getByRole("alert").textContent).toMatch(/value too long/)
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull()
  })

  const queuedItem = (id, note) => ({
    id,
    date: toIsoDate(new Date()), // on the list's first page
    type: "pull",
    exercises: [{ id: 1, name: "Deadlift (Barbell)", sets: 3, reps: 5, weight: 120 }],
    note,
    queuedAt: "2026-11-03T18:00:00.000Z",
  })

  test("a queue left from an earlier visit is sent as soon as the workouts load", async () => {
    const id = "00000000-0000-4000-8000-000000000001"
    localStorage.setItem(QUEUE_KEY, JSON.stringify([queuedItem(id, "left from yesterday")]))
    await renderApp()
    await waitFor(() => expect(localStorage.getItem(QUEUE_KEY)).toBeNull())
    expect((await serverRows("left from yesterday")).map((w) => w.id)).toEqual([id])
    expect(screen.queryByText("Čeká na připojení")).toBeNull()
  })

  test("a queued workout the server already has is listed once", async () => {
    const id = "00000000-0000-4000-8000-000000000002"
    await supabase.from("workouts").insert({ ...queuedItem(id, "already there"), user_id: "demo-user" })
    localStorage.setItem(QUEUE_KEY, JSON.stringify([queuedItem(id, "already there")]))
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    await renderApp()
    expect(screen.getAllByText("already there")).toHaveLength(1)
    expect(screen.queryByText("Čeká na připojení")).toBeNull()
  })

  test("without crypto.randomUUID (plain http) a new workout still saves, with the database's id", async () => {
    const original = globalThis.crypto.randomUUID
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true })
    try {
      const user = await renderApp()
      const form = await fillNewWorkout(user, "plain http")
      await user.click(form.getByRole("button", { name: "Uložit trénink" }))
      expect(screen.queryByRole("dialog", FORM)).toBeNull()
      expect(await serverRows("plain http")).toHaveLength(1)
    } finally {
      Object.defineProperty(globalThis.crypto, "randomUUID", { value: original, configurable: true })
    }
  })

  test("a new workout saved online keeps the id made in the browser", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "online id")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    const [row] = await serverRows("online id")
    expect(String(row.id)).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe("saving on a slow connection", () => {
  const ID = "00000000-0000-4000-8000-0000000000ee"
  const note = () => screen.getByRole("dialog", FORM).querySelector("textarea")
  const rowsWith = async (pattern) =>
    (await supabase.from("workouts").select("*").eq("user_id", "demo-user")).data.filter((w) => pattern.test(w.note ?? ""))

  // Writes reach the server at once, but their answers wait for release(). answer: something else to say then.
  function slowWrites(answer) {
    const from = supabase.from
    const waiting = []
    let open = false
    vi.spyOn(supabase, "from").mockImplementation((name) => {
      const real = from(name)
      if (name !== "workouts") return real
      let writes = false
      const proxy = new Proxy(real, {
        get(target, method) {
          if (method === "then") {
            if (!writes || open) return target.then.bind(target)
            return (resolve, reject) => {
              const done = target.then((r) => r)
              new Promise((go) => waiting.push(go)).then(() => answer ?? done).then(resolve, reject)
            }
          }
          if (!(method in target)) return undefined
          return (...args) => {
            if (["insert", "update", "upsert", "delete"].includes(method)) writes = true
            target[method](...args)
            return proxy
          }
        },
      })
      return proxy
    })
    return async () => {
      open = true
      await act(async () => waiting.splice(0).forEach((go) => go()))
    }
  }

  beforeEach(async () => {
    await supabase.from("workouts").insert({
      id: ID,
      user_id: "demo-user",
      date: toIsoDate(new Date()),
      type: "pull",
      exercises: [{ id: 1, name: "Deadlift (Conventional)", sets: 3, reps: 5, weight: 120 }],
      note: "slow",
    })
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    cleanup()
    for (const row of await rowsWith(/slow/)) await supabase.from("workouts").delete().eq("id", row.id)
  })

  async function openEdit(user, text = "slow") {
    await user.click(within(screen.getByText(text).closest(".workout-card")).getByRole("button", { name: /^Upravit trénink/ }))
    return within(screen.getByRole("dialog", FORM))
  }

  test("a new workout tapped several times is saved once, and the form says it is saving", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "slow new")
    const release = slowWrites()
    const save = form.getByRole("button", { name: "Uložit trénink" })
    await user.dblClick(save)
    expect(save.textContent).toBe("Ukládám…")
    expect(save.getAttribute("aria-disabled")).toBe("true")
    await user.click(save)
    await release()
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect(await rowsWith(/slow new/)).toHaveLength(1)
  })

  test("a new workout that arrived although an error came back is recognised the next time", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "slow new")
    const release = slowWrites({ data: null, error: { message: "duplicate key value", code: "23505" }, status: 500 })
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await release()
    expect(form.getByRole("alert").textContent).toMatch(/duplicate key/)
    await user.type(note(), " longer")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect((await rowsWith(/slow new/)).map((w) => w.note)).toEqual(["slow new longer"])
    expect(screen.queryByText("Čeká na rozhodnutí")).toBeNull()
  })

  test("a workout sent just before a reload isn't saved twice, nor is one from another tab replaced", async () => {
    let user = await renderApp()
    let form = await fillNewWorkout(user, "slow new")
    slowWrites()
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    cleanup() // the answer never comes, the draft is still there
    vi.restoreAllMocks()
    user = await renderApp()
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    form = within(screen.getByRole("dialog", FORM))
    expect(note().value).toBe("slow new")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect(await rowsWith(/slow new/)).toHaveLength(1)

    // The same draft open here while another tab has already queued its version.
    await fillNewWorkout(user, "slow here")
    const { id } = JSON.parse(localStorage.getItem("fitness.workoutDraft.demo-user"))
    const queued = { id, date: toIsoDate(new Date()), type: "pull", exercises: [], note: "slow other tab" }
    localStorage.setItem("fitness.pendingWorkouts.demo-user", JSON.stringify([queued]))
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    await user.click(within(screen.getByRole("dialog", FORM)).getByRole("button", { name: "Uložit trénink" }))
    expect(await screen.findByText(/v jiné záložce změnil/)).toBeTruthy()
    expect(screen.getByText("slow other tab")).toBeTruthy()
    localStorage.clear()
  })

  test("a request the browser repeats itself isn't an error", async () => {
    // What a repeated POST does: the first one saves the row, the answer is to the second.
    const from = supabase.from
    vi.spyOn(supabase, "from").mockImplementation((name) => {
      const real = from(name)
      for (const method of ["insert", "upsert"]) {
        const write = real[method]
        real[method] = (row, options) => {
          if (name === "workouts") from("workouts").insert(row).then(() => {})
          return write(row, options)
        }
      }
      return real
    })
    const user = await renderApp()
    const form = await fillNewWorkout(user, "slow twice")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect(await rowsWith(/slow twice/)).toHaveLength(1)
  })

  test("what is typed while a new workout is being saved stays, and is saved into the same workout", async () => {
    const user = await renderApp()
    const form = await fillNewWorkout(user, "slow new")
    const release = slowWrites()
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await user.type(note(), " and more")
    await release()
    expect(note().value).toBe("slow new and more")
    expect(form.getByRole("status").textContent).toMatch(/uložená/)
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect((await rowsWith(/slow new/)).map((w) => w.note)).toEqual(["slow new and more"])
    expect(localStorage.getItem("fitness.workoutDraft.demo-user")).toBeNull()
  })

  test("a second edit made before the answer to the first builds on it", async () => {
    const user = await renderApp()
    const form = await openEdit(user)
    const release = slowWrites()
    await user.type(note(), " one")
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    await user.type(note(), " two")
    await release()
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect((await rowsWith(/slow/)).map((w) => w.note)).toEqual(["slow one two"])
    expect(screen.queryByText("Čeká na rozhodnutí")).toBeNull()
  })

  test("also when the form was closed and opened again in the meantime", async () => {
    const user = await renderApp()
    let form = await openEdit(user)
    const release = slowWrites()
    await user.type(note(), " one")
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    await user.keyboard("{Escape}")
    form = await openEdit(user)
    expect(note().value).toBe("slow one")
    await user.type(note(), " two")
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    await release()
    await waitFor(() => expect(screen.queryByRole("dialog", FORM)).toBeNull())
    expect((await rowsWith(/slow/)).map((w) => w.note)).toEqual(["slow one two"])
    expect(screen.queryByText("Čeká na rozhodnutí")).toBeNull()
  })

  test("an answer that comes after another form was opened leaves that form alone", async () => {
    const user = await renderApp()
    const form = await openEdit(user)
    const release = slowWrites()
    await user.type(note(), " one")
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    await user.type(note(), "another")
    await release()
    expect(note().value).toBe("another")
    expect((await rowsWith(/slow/)).map((w) => w.note)).toEqual(["slow one"])
  })

  test("an edit refused after its form was closed isn't lost", async () => {
    const user = await renderApp()
    const form = await openEdit(user)
    vi.spyOn(console, "error").mockImplementation(() => {})
    let answer
    const from = supabase.from
    vi.spyOn(supabase, "from").mockImplementation((name) => {
      const real = from(name)
      if (name === "workouts") real.update = () => {
        const failing = failingQuery("too long", 400)
        failing.then = (resolve) => new Promise((go) => (answer = go)).then(() => resolve({ data: null, error: { message: "too long", code: "23514" }, status: 400 }))
        return failing
      }
      return real
    })
    await user.type(note(), " one")
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    await user.keyboard("{Escape}")
    await act(async () => answer())
    await act(async () => answer())
    expect(await screen.findByText("Důvod: too long")).toBeTruthy()
    expect(screen.getByText("slow one")).toBeTruthy()
  })

  test("a conflict that doesn't fit in the browser says so and shows the other version", async () => {
    const user = await renderApp()
    const form = await openEdit(user)
    await supabase.from("workouts").update({ note: "slow elsewhere" }).eq("id", ID)
    vi.spyOn(console, "error").mockImplementation(() => {})
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (key, value) {
      if (key.includes("pendingChanges")) throw new DOMException("full", "QuotaExceededError")
      return setItem.call(this, key, value)
    })
    await user.type(note(), " mine")
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
    const message = (await form.findByRole("alert")).textContent
    expect(message).toMatch(/jinde změnil/)
    expect(message).toMatch(/Deadlift \(Conventional\) 3×5.*slow elsewhere/)
    expect(message).toMatch(/úložiště prohlížeče/)
    expect(message).not.toMatch(/až se připojíš/)
    expect((await rowsWith(/slow/)).map((w) => w.note)).toEqual(["slow elsewhere"])
    await user.keyboard("{Escape}")
    expect(screen.getByText("slow elsewhere")).toBeTruthy()
  })
})

describe("changing saved workouts with no connection", () => {
  const CHANGES_KEY = "fitness.pendingChanges.demo-user"
  const QUEUE_KEY = "fitness.pendingWorkouts.demo-user"
  const ID = "00000000-0000-4000-8000-0000000000dd"
  const waiting = () => JSON.parse(localStorage.getItem(CHANGES_KEY) ?? "[]")
  const row = (note) => ({
    id: ID,
    user_id: "demo-user",
    date: toIsoDate(new Date()),
    type: "pull",
    exercises: [{ id: 1, name: "Deadlift (Conventional)", sets: 3, reps: 5, weight: 120 }],
    note,
  })
  const put = async (note) => {
    await supabase.from("workouts").delete().eq("id", ID)
    if (note !== null) await supabase.from("workouts").insert(row(note))
  }
  const onServer = async () => (await supabase.from("workouts").select("*").eq("id", ID)).data[0]?.note ?? null
  const card = (note) => within(screen.getByText(note).closest(".workout-card"))
  let onLine
  const reconnect = () => {
    onLine.mockReturnValue(true)
    act(() => void window.dispatchEvent(new Event("online")))
  }

  beforeEach(async () => {
    await put("before")
    onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    cleanup()
    await put(null)
  })

  async function editNote(user, from, to) {
    await user.click(card(from).getByRole("button", { name: /^Upravit trénink/ }))
    const form = within(screen.getByRole("dialog", FORM))
    await user.clear(form.getByLabelText("Poznámka"))
    await user.type(form.getByLabelText("Poznámka"), to)
    await user.click(form.getByRole("button", { name: "Uložit změny" }))
  }

  async function remove(user, note) {
    await user.click(card(note).getByRole("button", { name: /^Smazat trénink/ }))
    await user.click(card(note).getByRole("button", { name: "Smazat" }))
  }

  test("edits wait in the list, over a reload, and the last one is sent", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    await editNote(user, "before", "first")
    expect(screen.queryByRole("dialog", FORM)).toBeNull()
    expect(screen.getByText("1 změna čeká na připojení.")).toBeTruthy()
    expect(card("first").getByText("Úprava čeká na připojení")).toBeTruthy()
    await editNote(user, "first", "second")
    expect(await onServer()).toBe("before")

    cleanup() // the history isn't kept on the device, what was changed is
    render(<App />)
    expect(await screen.findByText("second")).toBeTruthy()
    reconnect()
    await waitFor(() => expect(localStorage.getItem(CHANGES_KEY)).toBeNull())
    expect(await onServer()).toBe("second")
    await waitFor(() => expect(screen.queryByText("Úprava čeká na připojení")).toBeNull())
    expect(screen.getAllByText("second")).toHaveLength(1)
  })

  test("opening a workout and saving it as it was queues nothing", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    await editNote(user, "before", "before")
    expect(screen.queryByRole("dialog", FORM)).toBeNull()
    expect(waiting()).toEqual([])
  })

  test("a deletion is out of the numbers at once, can be taken back, and is sent", async () => {
    const user = await renderApp()
    const count = () => Number(screen.getByRole("heading", { name: /^Tréninky \d+$/ }).textContent.match(/\d+/)[0])
    const total = count()
    onLine.mockReturnValue(false)
    await remove(user, "before")
    expect(await card("before").findByText("Smaže se po připojení")).toBeTruthy()
    expect(count()).toBe(total - 1)

    await user.click(card("before").getByRole("button", { name: /^Nemazat trénink/ }))
    await waitFor(() => expect(waiting()).toEqual([]))
    expect(count()).toBe(total)

    await remove(user, "before")
    await card("before").findByText("Smaže se po připojení")
    reconnect()
    await waitFor(() => expect(screen.queryByText("before")).toBeNull())
    expect(await onServer()).toBeNull()
  })

  test("a request that fails for the connection is queued as maybe sent", async () => {
    const user = await renderApp()
    failTable("workouts", "TypeError: Failed to fetch")
    await editNote(user, "before", "after")
    expect(waiting()[0].known).toHaveLength(1)
    vi.mocked(supabase.from).mockRestore()
    await user.click(screen.getByRole("button", { name: "Odeslat teď" }))
    await waitFor(() => expect(waiting()).toEqual([]))
    expect(await onServer()).toBe("after")
  })

  test("changed elsewhere: both versions are shown and nothing is overwritten until chosen", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    await editNote(user, "before", "mine")
    await put("theirs")
    reconnect()
    expect(await screen.findByText("1 změna čeká na tvoje rozhodnutí.")).toBeTruthy()
    expect(await onServer()).toBe("theirs")
    expect(card("mine").getByText("theirs")).toBeTruthy()
    expect(card("mine").queryByRole("button", { name: /^Upravit trénink/ })).toBeNull()
    await user.click(card("mine").getByRole("button", { name: "Nechat tuhle" }))
    await waitFor(() => expect(waiting()).toEqual([]))
    expect(await onServer()).toBe("mine")
  })

  test("keeping the account's version shows it", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    await editNote(user, "before", "mine")
    await put("theirs")
    reconnect()
    await user.click(await screen.findByRole("button", { name: "Nechat tu z účtu" }))
    await waitFor(() => expect(screen.queryByText("mine")).toBeNull())
    expect(screen.getByText("theirs")).toBeTruthy()
    expect(await onServer()).toBe("theirs")
  })

  test("deleted elsewhere: the edit can be put back or dropped", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    await editNote(user, "before", "mine")
    await put(null)
    reconnect()
    await user.click(await screen.findByRole("button", { name: "Zahodit úpravu" }))
    await waitFor(() => expect(screen.queryByText("mine")).toBeNull())
    expect(await onServer()).toBeNull()
  })

  test("a page left open doesn't overwrite a newer version online either", async () => {
    const user = await renderApp()
    await put("newer")
    await editNote(user, "before", "stale")
    expect(await screen.findByText("1 změna čeká na tvoje rozhodnutí.")).toBeTruthy()
    expect(await onServer()).toBe("newer")
  })

  test("a new workout that waits can be edited and deleted", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    const form = await fillNewWorkout(user, "queued one")
    await user.click(form.getByRole("button", { name: "Uložit trénink" }))
    await editNote(user, "queued one", "queued two")
    expect(JSON.parse(localStorage.getItem(QUEUE_KEY))).toHaveLength(1)
    expect(waiting()).toEqual([])
    await user.click(card("queued two").getByRole("button", { name: /^Smazat trénink/ }))
    await user.click(card("queued two").getByRole("button", { name: "Zahodit" }))
    await waitFor(() => expect(screen.queryByText("queued two")).toBeNull())
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull()
  })

  test("a refused edit says why and can be thrown away", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    await editNote(user, "before", "mine")
    failTable("workouts", "check constraint failed", 400)
    reconnect()
    expect(await screen.findByText("Důvod: check constraint failed")).toBeTruthy()
    expect(screen.getByText("1 změnu server odmítl.")).toBeTruthy()
    vi.mocked(supabase.from).mockRestore()
    await user.click(card("mine").getByRole("button", { name: /^Zahodit úpravu tréninku/ }))
    await user.click(card("mine").getByRole("button", { name: "Zahodit" }))
    await waitFor(() => expect(screen.getByText("before")).toBeTruthy())
    expect(waiting()).toEqual([])
  })

  test("what another tab sent is loaded here", async () => {
    const user = await renderApp()
    onLine.mockReturnValue(false)
    await editNote(user, "before", "sent by the other tab")
    onLine.mockReturnValue(true)
    await put("sent by the other tab")
    localStorage.removeItem(CHANGES_KEY)
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: CHANGES_KEY })))
    await waitFor(() => expect(screen.getByText("sent by the other tab")).toBeTruthy())
    expect(screen.queryByText("Úprava čeká na připojení")).toBeNull()
  })

  test("a load that started before a save doesn't bring the old version back", async () => {
    const release = delayFirstQuery("workouts")
    render(<App />)
    await screen.findByRole("button", { name: "Nový trénink" })
    await waitFor(() => expect(supabase.from).toHaveBeenCalledWith("workouts"))
    localStorage.setItem(CHANGES_KEY, JSON.stringify([{ id: ID, base: row("before"), known: [], next: row("after"), queuedAt: "" }]))
    act(() => void window.dispatchEvent(new Event("online")))
    await waitFor(() => expect(waiting()).toEqual([]))
    release()
    expect(await screen.findByText("after")).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText("Squat (Barbell Back)").length).toBeGreaterThan(0), { timeout: 5000 })
    expect(screen.queryByText("before")).toBeNull()
  })
})

describe("opening the app with no connection", () => {
  const QUEUE_KEY = "fitness.pendingWorkouts.demo-user"
  const USER = { userId: "demo-user", email: "demo@example.com" }

  // What supabase-js does when the stored token has expired and can't be renewed.
  function expiredSession(error) {
    const getSession = vi.spyOn(supabase.auth, "getSession").mockResolvedValue({ data: { session: null }, error })
    vi.spyOn(supabase.auth, "onAuthStateChange").mockImplementation((cb) => {
      cb("INITIAL_SESSION", null)
      return { data: { subscription: { unsubscribe() {} } } }
    })
    return getSession
  }

  const unreachable = Object.assign(new Error("Failed to fetch"), { name: "AuthRetryableFetchError" })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test("the lifter stays signed in, sees the queue and can add to it; the rest loads once online", async () => {
    localStorage.setItem("user", JSON.stringify(USER))
    const from = vi.spyOn(supabase, "from")
    const getSession = expiredSession(unreachable)
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const user = userEvent.setup()
    render(<App />)

    expect((await screen.findByRole("alert")).textContent).toMatch(/^Nejde se připojit/)
    await fillNewWorkout(user, "from the basement")
    await user.click(within(screen.getByRole("dialog", FORM)).getByRole("button", { name: "Uložit trénink" }))
    expect(await screen.findByText("from the basement")).toBeTruthy()
    // The default plan is on screen; changing it now would later replace the real one.
    await waitFor(() => expect(screen.getByLabelText("Plán na Pondělí").disabled).toBe(true))
    // Nothing went out with the anonymous key.
    expect(from).not.toHaveBeenCalled()

    getSession.mockRestore()
    onLine.mockReturnValue(true)
    window.dispatchEvent(new Event("online"))
    await screen.findAllByText("Squat (Barbell Back)", {}, { timeout: 5000 })
    await waitFor(() => expect(localStorage.getItem(QUEUE_KEY)).toBeNull())
    expect(screen.queryByText(/^Nejde se připojit/)).toBeNull()
    await waitFor(() => expect(screen.getByLabelText("Plán na Pondělí").disabled).toBe(false))
  })

  test("a session that is really gone still ends on the login page", async () => {
    localStorage.setItem("user", JSON.stringify(USER))
    expiredSession(null)
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.spyOn(console, "warn").mockImplementation(() => {})
    render(<App />)
    expect(await screen.findByLabelText("Heslo")).toBeTruthy()
    expect(localStorage.getItem("user")).toBeNull()
  })

  test("another user on the device sees neither the queue nor the workouts of the first", async () => {
    localStorage.setItem(
      "fitness.pendingWorkouts.someone-else",
      JSON.stringify([{ id: "x", date: toIsoDate(new Date()), type: "push", exercises: [], note: "not yours" }]),
    )
    await renderApp()
    expect(screen.queryByText("not yours")).toBeNull()
    expect(JSON.parse(localStorage.getItem("fitness.pendingWorkouts.someone-else"))).toHaveLength(1)
  })
})

describe("offering to install the app", () => {
  const heading = () => screen.queryByRole("heading", { name: "Měj aplikaci na ploše" })

  // The browser's install event; the store in lib/installApp.js listens from the start.
  function browserOffers(outcome = "accepted") {
    const event = new Event("beforeinstallprompt", { cancelable: true })
    event.prompt = vi.fn(async () => {})
    event.userChoice = Promise.resolve({ outcome })
    act(() => void window.dispatchEvent(event))
    return event
  }

  // Leaves the shared store without an event for the next test.
  afterEach(async () => {
    vi.restoreAllMocks()
    cleanup()
    const user = userEvent.setup()
    localStorage.clear()
    render(<App />)
    browserOffers()
    await user.click(await screen.findByRole("button", { name: "Nainstalovat" }, { timeout: 5000 }))
  })

  test("on the overview, not during a workout, and the button opens the browser's prompt", async () => {
    const user = await renderApp()
    expect(heading()).toBeNull()
    const event = browserOffers()
    expect(heading()).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Nový trénink" }))
    expect(heading()).toBeNull()
    await user.click(within(screen.getByRole("dialog", FORM)).getByRole("button", { name: "Zrušit" }))
    expect(heading()).toBeNull() // the workout may go on for a while after the form

    cleanup()
    await renderApp()
    await user.click(screen.getByRole("button", { name: "Nainstalovat" }))
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(heading()).toBeNull()
  })

  test.each([
    ["Ne, díky", "accepted"],
    ["Nainstalovat", "dismissed"],
  ])("%s, then no: it doesn't come back, but Settings still has it", async (button, outcome) => {
    let user = await renderApp()
    browserOffers(outcome)
    await user.click(screen.getByRole("button", { name: button }))
    await waitFor(() => expect(localStorage.getItem("fitness.installOffer")).toBe("dismissed"))
    cleanup()
    user = await renderApp()
    browserOffers()
    expect(heading()).toBeNull()
    await user.click(screen.getByRole("button", { name: "Nastavení" }))
    expect(screen.getByRole("button", { name: "Nainstalovat" })).toBeTruthy()
  })

  test("not to someone with hardly any workouts", async () => {
    const { data } = await supabase.from("workouts").select("*").eq("user_id", "demo-user")
    const original = supabase.from
    let count = 2
    vi.spyOn(supabase, "from").mockImplementation((name) => {
      if (name !== "workouts") return original(name)
      const builder = failingQuery("")
      builder.then = (resolve) => resolve({ data: data.slice(0, count), error: null, status: 200 })
      return builder
    })
    render(<App />)
    browserOffers()
    await screen.findByRole("heading", { name: "Tréninky 2" })
    expect(heading()).toBeNull()
    cleanup()
    count = 3
    render(<App />)
    await screen.findByRole("heading", { name: "Tréninky 3" })
    expect(heading()).toBeTruthy()
  })

  test("not when the workouts couldn't be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    failTable("workouts", "boom")
    render(<App />)
    await screen.findByRole("alert")
    browserOffers()
    expect(heading()).toBeNull()
  })

  test("Safari on an iPhone gets the steps instead of a button", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1",
    )
    await renderApp()
    expect(heading().closest("section").textContent).toMatch(/Sdílet.*Přidat na plochu/)
    expect(screen.queryByRole("button", { name: "Nainstalovat" })).toBeNull()
  })
})
