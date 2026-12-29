// What App does again when the log hasn't changed: going through all of it is the slow part of the app
// once there are hundreds of workouts. Counts, not times, on the demo client.
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import App from "./App"
import { weeklyAdherence } from "./lib/adherence"
import { bestLifts, standingRecords } from "./lib/records"
import { oneRepMaxHistory, personalRecords, summarize } from "./lib/stats"

vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))

const { counted } = vi.hoisted(() => ({ counted: async (importOriginal, names) => {
  const real = await importOriginal()
  return { ...real, ...Object.fromEntries(names.map((name) => [name, vi.fn(real[name])])) }
} }))
vi.mock("./lib/adherence", (importOriginal) => counted(importOriginal, ["weeklyAdherence"]))
vi.mock("./lib/records", (importOriginal) => counted(importOriginal, ["bestLifts", "standingRecords"]))
vi.mock("./lib/stats", (importOriginal) => counted(importOriginal, ["oneRepMaxHistory", "personalRecords", "summarize"]))

const wholeLog = { weeklyAdherence, oneRepMaxHistory, personalRecords, summarize, standingRecords, bestLifts }
const calls = () => Object.fromEntries(Object.entries(wholeLog).map(([name, fn]) => [name, fn.mock.calls.length]))
const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
const click = (name) => fireEvent.click(screen.getByRole("button", { name }))

beforeEach(async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 23, 58)) // Monday
  render(<App />)
  await advance(1000)
  screen.getAllByText("Squat (Barbell Back)")
})
afterEach(() => vi.useRealTimers())

test("a running rest timer changes only its clock", async () => {
  click("Pauza 1:30")
  const before = calls()
  await advance(5000)
  expect(screen.getByRole("timer").textContent).toBe("1:25")
  expect(calls()).toEqual(before)
})

test("opening the form leaves the dashboard alone, and typing in it doesn't go through the log", async () => {
  const before = calls()
  click("Nový trénink")
  const dialog = within(screen.getByRole("dialog"))
  // Its own list of records, over what is in the form and before it.
  expect(calls()).toEqual({ ...before, standingRecords: before.standingRecords + 1 })

  fireEvent.click(dialog.getByLabelText("Vlastní název cviku"))
  fireEvent.change(dialog.getByLabelText("Cvik"), { target: { value: "Bench Press (Barbell)" } })
  dialog.getByText(/Minule/)
  const chosen = calls()
  for (const text of ["g", "go", "good"]) fireEvent.change(dialog.getByLabelText("Poznámka"), { target: { value: text } })
  fireEvent.change(dialog.getByRole("spinbutton", { name: /^Váha/ }), { target: { value: "300" } })
  dialog.getByText(/nově 300/)
  expect(calls()).toEqual(chosen)
})

test("the history of an exercise leaves the dashboard alone, and the running rest leaves the history alone", async () => {
  click("Pauza 1:30")
  const before = calls()
  fireEvent.click(screen.getAllByRole("button", { name: "Squat (Barbell Back)" })[0])
  screen.getByRole("dialog", { name: "Squat (Barbell Back)" })
  await advance(5000)
  expect(calls()).toEqual({ ...before, oneRepMaxHistory: before.oneRepMaxHistory + 1 })
})

test("a new day changes the cards although the log is the same", async () => {
  expect(document.querySelector(".adherence-day.is-today, .adherence-day.is-done, .adherence-day.is-other").textContent).toMatch(/28\. 12\./)
  const before = calls()
  await advance(5 * 60_000)
  click("Pauza 1:30")
  expect(calls()).toMatchObject({ weeklyAdherence: before.weeklyAdherence + 1, summarize: before.summarize + 1, personalRecords: before.personalRecords })
  expect(screen.getByRole("button", { name: /^Pondělí 28\. 12\.: (Splněno|Vynecháno|Jiný)/ })).toBeTruthy()
})
