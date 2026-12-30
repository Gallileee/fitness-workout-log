import { afterEach, expect, test, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
vi.mock("./supabaseClient", () => import("./demo/demoSupabaseClient.js"))
import App from "./App"
import ErrorPage from "./components/ErrorPage"
import { replaceTable, supabase } from "./demo/demoSupabaseClient.js"
import { asStored, readableWorkout } from "./lib/readable"
import { loadChanges, mayReplace, queueChange, versionOf } from "./lib/pendingChanges"
import WorkoutList from "./components/WorkoutList"

const good = { id: "good", date: "2026-12-20", type: "push", note: "", exercises: [{ id: 1, name: "Bench", sets: 3, reps: 5, weight: 80 }] }
const bad = { id: "bad", date: "2026-12-21", type: "pull", note: null, exercises: [null, { id: {}, name: "Row", sets: 3, reps: 8, weight: "x", timed: 1 }, { sets: 2 }, { name: 21, sets: 1, reps: 21, weight: 20 }] }

afterEach(() => localStorage.clear())

test("a workout that is fine stays the same object", () => {
  expect(readableWorkout(good)).toBe(good)
  const old = { ...good, exercises: [{ name: "Bench", sets: "3", reps: "8", weight: "" }] } // as an early version wrote them
  expect(readableWorkout(old)).toBe(old)
})

test("a damaged one keeps what can be read, and knows what is stored", () => {
  const read = readableWorkout(bad)
  expect(read.exercises).toEqual([{ name: "Row", sets: 3, reps: 8 }, { name: "21", sets: 1, reps: 21, weight: 20 }])
  expect(versionOf({ ...read })).toEqual(versionOf(bad))
  expect(asStored(readableWorkout(read))).toBe(bad)
  expect(versionOf({ ...read, note: "changed" })).toMatchObject({ note: "changed", exercises: read.exercises })
  expect(JSON.parse(JSON.stringify(read))).not.toHaveProperty("stored")
})

test("in the whole app: it is shown, and an edit repairs it without asking which version to keep", async () => {
  const { data } = await supabase.auth.getSession()
  const user_id = data.session.user.id
  replaceTable("workouts", [good, bad].map((w) => ({ ...w, user_id })))
  const user = userEvent.setup()
  render(<App />)
  expect((await screen.findAllByText("Row")).length).toBeGreaterThan(0)
  await user.click(screen.getByRole("button", { name: /^Upravit trénink po 21\. 12\./ }))
  const form = within(screen.getByRole("dialog", { name: "Upravit trénink" }))
  await user.type(form.getByLabelText("Poznámka"), "opraveno")
  await user.click(form.getByRole("button", { name: "Uložit změny" }))
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Upravit trénink" })).toBeNull())
  expect(screen.queryByText(/mezitím/)).toBeNull()
  const row = (await supabase.from("workouts").select("*").eq("user_id", user_id)).data.find((w) => w.id === "bad")
  expect(row.note).toBe("opraveno")
  expect(row.exercises.map((ex) => ex.name)).toEqual(["Row", "21"])
})

test("edited with no connection, the change isn't lost", () => {
  const next = versionOf({ ...readableWorkout(bad), note: "x", exercises: good.exercises })
  expect(queueChange(localStorage, "me", { id: "bad", from: readableWorkout(bad), next, known: [versionOf(bad)] })).toBe("")
  const [change] = loadChanges(localStorage, "me")
  expect(change.next.note).toBe("x")
  expect(mayReplace(change, versionOf(bad))).toBe(true)
})

test("damaged in the account and changed there too: both versions are shown", () => {
  const conflict = { theirs: versionOf(bad) }
  render(<WorkoutList workouts={[{ ...good, change: "edit", conflict }]} units="metric" onEdit={() => {}} onDelete={() => {}} onResolve={() => {}} emptyText="" />)
  expect(within(screen.getByRole("group", { name: "Dvě verze tréninku" })).getByText("Row")).toBeTruthy()
})

test("an error in the app isn't an empty page", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {})
  const Broken = () => {
    throw new Error("x")
  }
  render(
    <ErrorPage>
      <Broken />
    </ErrorPage>,
  )
  expect(screen.getByRole("button", { name: "Načíst znovu" })).toBeTruthy()
  error.mockRestore()
})
