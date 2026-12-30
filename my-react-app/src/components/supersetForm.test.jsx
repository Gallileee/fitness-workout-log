import { describe, expect, test, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutForm from "./WorkoutForm"

const fly = { id: 1, name: "Fly", sets: 2, reps: 10, weight: 20 }
const row = { id: 2, name: "Row", sets: 2, reps: 10, weight: 40 }

function setup(props) {
  const onSave = vi.fn()
  const start = vi.fn()
  const restTimer = { start, stop: vi.fn(), running: false, remaining: 0 }
  render(<WorkoutForm initialDate="2026-12-30" initialExercises={[fly, row]} restTimer={restTimer} restSeconds={90} onSave={onSave} onCancel={() => {}} {...props} />)
  return { user: userEvent.setup(), onSave, start }
}
const press = (user, name) => user.click(screen.getByRole("button", { name }))
const add = async (user, name) => {
  await user.click(screen.getByLabelText("Vlastní název cviku"))
  await user.type(screen.getByLabelText("Cvik"), name)
  await press(user, "Přidat cvik")
}

describe("a superset in the form", () => {
  test("rests once in a round and says whose turn it is", async () => {
    const { user, start, onSave } = setup()
    await press(user, "Spojit do supersetu: Fly a Row")
    await press(user, "Série 1 hotová, Fly")
    expect(start).not.toHaveBeenCalled()
    expect(screen.getByText("na řadě").parentElement.textContent).toContain("Row")
    await press(user, "Série 1 hotová, Row")
    expect(start).toHaveBeenCalledTimes(1)
    expect(screen.getByText("na řadě").parentElement.textContent).toContain("Fly")
    await press(user, "Uložit trénink")
    expect(onSave.mock.calls[0][0].exercises.map((ex) => ex.superset)).toEqual(["1", "1"])
  })

  test("split again, each set has its rest", async () => {
    const { user, start } = setup()
    await press(user, "Spojit do supersetu: Fly a Row")
    await press(user, "Rozpojit superset: Fly a Row")
    await press(user, "Série 1 hotová, Fly")
    expect(start).toHaveBeenCalledTimes(1)
    expect(screen.queryByText("na řadě")).toBeNull()
  })

  test("a warm-up has its rest too", async () => {
    const { user, start } = setup({ initialExercises: [{ id: 0, name: "Fly", sets: 0, warmupSets: 1, reps: 10, weight: 10, superset: "1" }, { ...fly, superset: "1" }, { ...row, superset: "1" }] })
    await press(user, "Rozcvička 1 hotová, Fly")
    expect(start).toHaveBeenCalledTimes(1)
    await press(user, "Série 1 hotová, Fly")
    expect(start).toHaveBeenCalledTimes(1)
  })

  test("what was a superset last time is one again", async () => {
    const history = [{ id: "w", date: "2026-12-28", type: "push", exercises: [{ ...fly, superset: "1" }, { ...row, superset: "1" }] }]
    const { user } = setup({ initialExercises: [fly], history })
    await add(user, "Row")
    expect(screen.getByRole("button", { name: "Rozpojit superset: Fly a Row" })).toBeTruthy()
  })

  test("and what wasn't, isn't", async () => {
    const together = { id: "old", date: "2026-12-21", type: "push", exercises: [{ ...fly, superset: "1" }, { ...row, superset: "1" }] }
    const apart = { id: "new", date: "2026-12-28", type: "push", exercises: [fly, row] }
    const { user } = setup({ initialExercises: [fly], history: [apart, together] })
    await add(user, "Row")
    expect(screen.getByRole("button", { name: "Spojit do supersetu: Fly a Row" })).toBeTruthy()
  })
})
