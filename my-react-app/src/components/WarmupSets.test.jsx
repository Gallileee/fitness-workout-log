import { describe, test, expect, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import App from "../App"
import WorkoutForm from "./WorkoutForm"
import WorkoutList from "./WorkoutList"

vi.mock("../supabaseClient", () => import("../demo/demoSupabaseClient.js"))

const BENCH = "Bench Press (Barbell)"
const bench = (fields) => ({ id: 1, name: BENCH, sets: 3, reps: 5, weight: 100, ...fields })

function setup(props = {}) {
  const onSave = vi.fn()
  const user = userEvent.setup()
  render(<WorkoutForm onSave={onSave} onCancel={() => {}} initialDate="2026-12-29" {...props} />)
  const save = async () => {
    await user.click(screen.getByRole("button", { name: /^Uložit (trénink|změny)$/ }))
    return onSave.mock.calls[0][0].exercises.map(({ sets, warmupSets, reps, weight }) => [sets, warmupSets ?? 0, reps, weight])
  }
  return { user, save }
}
const button = (name) => screen.getByRole("button", { name })
const type = async (user, label, value) => {
  await user.clear(screen.getByLabelText(label))
  await user.type(screen.getByLabelText(label), value)
}

describe("warm-ups in the form", () => {
  test("a warm-up is added first, and the exercise stays chosen with last time's working numbers", async () => {
    const history = [{ id: "h", date: "2026-12-20", type: "push", exercises: [bench({ sets: 0, warmupSets: 2, weight: 40 }), bench({ id: 2 })] }]
    const { user, save } = setup({ history, plannedExercises: [BENCH] })
    await user.click(button(BENCH))
    expect(screen.getByText(/Minule/).parentElement.textContent).toContain("3×5 · 100 kg")
    expect(screen.queryByText(/40 kg/)).toBeNull()

    await user.click(screen.getByLabelText("Rozcvičovací série"))
    await type(user, "Série", "2")
    await type(user, /^Váha \(kg\)$/, "150")
    expect(screen.queryByText(/nově/)).toBeNull()
    await user.click(button("Přidat rozcvičku"))

    expect(screen.getByLabelText("Cvik").value).toBe(BENCH)
    expect(screen.getByLabelText("Rozcvičovací série").checked).toBe(false)
    expect([screen.getByLabelText("Série").value, screen.getByLabelText(/^Váha \(kg\)$/).value]).toEqual(["3", "100"])
    // Only warm-ups so far: the planned exercise isn't done yet.
    expect(button(BENCH)).toBeTruthy()

    await user.click(button("Přidat cvik"))
    expect(screen.getByText("Cviky v tréninku (1)")).toBeTruthy()
    expect(await save()).toEqual([[0, 2, 5, 150], [3, 0, 5, 100]])
  })

  test("the set editor marks a set of a saved workout, and takes it back", async () => {
    const { user, save } = setup({ isEditing: true, initialExercises: [bench()] })
    await user.click(button(/^Série 1, /))
    await user.click(within(screen.getByRole("group", { name: /^Série 1, / })).getByLabelText("Rozcvičovací série"))
    const editor = screen.getByRole("group", { name: /^Rozcvička 1, / })
    expect(within(editor).queryByText(/^Stejně/)).toBeNull()
    expect(screen.getByText("2×5 · 100 kg")).toBeTruthy()
    await user.click(button(/^Série 1, /))
    expect(button("Stejně i další série")).toBeTruthy()
    expect(await save()).toEqual([[0, 1, 5, 100], [2, 0, 5, 100]])
  })

  test("proposes warm-ups for an exercise with plates, once, from the keyboard too", async () => {
    const { user, save } = setup({ initialExercises: [bench(), { id: 9, name: "Dumbbell Curl", sets: 3, reps: 10, weight: 12 }] })
    expect(screen.queryByRole("button", { name: "Přidat rozcvičku, Dumbbell Curl" })).toBeNull()
    button(`Přidat rozcvičku, ${BENCH}`).focus()
    await user.keyboard("{Enter}")
    expect(document.activeElement).toBe(button(/^Rozcvička 1, .*10 opakování, 20 kg$/))
    expect(screen.queryByRole("button", { name: `Přidat rozcvičku, ${BENCH}` })).toBeNull()
    expect(await save()).toEqual([[0, 1, 10, 20], [0, 1, 5, 50], [0, 1, 3, 70], [0, 1, 2, 85], [3, 0, 5, 100], [3, 0, 10, 12]])
  })

  test("warm-ups are ticked off first, under their own name", async () => {
    const onDraftChange = vi.fn()
    const { user } = setup({ onDraftChange, initialExercises: [bench({ sets: 0, warmupSets: 1, weight: 50 }), bench({ id: 2, sets: 1 })] })
    await user.click(button(`Rozcvička 1 hotová, ${BENCH}`))
    await user.click(button(`Série 1 hotová, ${BENCH}`))
    expect(button(`Všechny série hotové, ${BENCH}`)).toBeTruthy()
    expect(onDraftChange.mock.calls.at(-1)[0].done).toEqual({ 1: 2 })
  })

  test("no proposal once a set is ticked off", async () => {
    const { user } = setup({ initialExercises: [bench()] })
    await user.click(button(`Série 1 hotová, ${BENCH}`))
    expect(screen.queryByRole("button", { name: `Přidat rozcvičku, ${BENCH}` })).toBeNull()
  })
})

test("a warm-up queued offline waits where the version before doesn't touch it", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  const user = userEvent.setup()
  localStorage.setItem("fitness.workoutDraft.demo-user", JSON.stringify({ date: "2026-12-29", type: "push", note: "", exercises: [bench({ sets: 0, warmupSets: 2 })] }))
  render(<App />)
  await user.click((await screen.findAllByRole("button", { name: "Nový trénink" }))[0])
  await user.click(await screen.findByRole("button", { name: "Uložit trénink" }))
  await screen.findByText("1 trénink čeká na připojení.")
  expect(localStorage.getItem("fitness.pendingWorkouts.demo-user")).toBeNull()
  expect(JSON.parse(localStorage.getItem("fitness.pendingChanges.demo-user"))).toMatchObject([{ base: null, next: { exercises: [{ sets: 0, warmupSets: 2 }] } }])
})

test("a template from a workout with only warm-ups: the card says why not", async () => {
  const user = userEvent.setup()
  localStorage.setItem("fitness.workoutDraft.demo-user", JSON.stringify({ date: "2026-12-31", type: "push", note: "", exercises: [bench({ sets: 0, warmupSets: 2 })] }))
  render(<App />)
  await screen.findAllByText("Squat (Barbell Back)")
  await user.click(screen.getAllByRole("button", { name: "Nový trénink" })[0])
  await user.click(await screen.findByRole("button", { name: "Uložit trénink" }))
  await user.click(await screen.findByRole("button", { name: "Uložit trénink čt 31. 12. 2026 jako šablonu" }))
  await user.click(screen.getByRole("button", { name: "Uložit" }))
  expect((await screen.findByRole("alert")).textContent).toBe("Šablonu se nepodařilo uložit: trénink má jen rozcvičovací série a ty do šablony nepatří.")
})

test("the history shows warm-ups on their own line and out of the volume", () => {
  const exercises = [bench({ sets: 0, warmupSets: 2, weight: 50 }), bench({ id: 2 })]
  render(<WorkoutList workouts={[{ id: "a", date: "2026-12-28", type: "push", exercises }]} units="metric" onEdit={() => {}} onDelete={() => {}} />)
  expect(screen.getByText(/^Rozcvička:/).textContent).toBe("Rozcvička: 2×5 · 50 kg")
  expect(screen.getByText(/1\s?500 kg/)).toBeTruthy()
})
