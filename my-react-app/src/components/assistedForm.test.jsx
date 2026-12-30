import { expect, test, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutForm from "./WorkoutForm"

const NAME = "Pull-up (Assisted)"
function setup(props) {
  const onSave = vi.fn()
  render(<WorkoutForm initialDate="2026-12-30" initialType="other" onSave={onSave} onCancel={() => {}} {...props} />)
  return { user: userEvent.setup(), onSave }
}
const saved = async (user, onSave) => {
  await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
  return onSave.mock.calls[0][0].exercises.map((ex) => [ex.sets, ex.reps, ex.weight])
}

test("help is typed as a plain number and stored below zero", async () => {
  const { user, onSave } = setup()
  await user.selectOptions(screen.getByLabelText("Cvik"), NAME)
  expect(screen.getByLabelText("Dopomoc (kg)").value).toBe("20")
  await user.click(screen.getByRole("button", { name: "Přidat cvik" }))
  await user.click(screen.getByRole("button", { name: `Série 3, ${NAME}: 10 -20 kg (dopomoc)` }))
  const editor = within(screen.getByRole("group", { name: `Série 3, ${NAME}` }))
  await user.clear(editor.getByLabelText("Dopomoc (kg)"))
  await user.type(editor.getByLabelText("Dopomoc (kg)"), "25")
  expect(await saved(user, onSave)).toEqual([[2, 10, -20], [1, 10, -25]])
})

test("the next exercise has a weight again", async () => {
  const { user } = setup()
  await user.selectOptions(screen.getByLabelText("Cvik"), NAME)
  await user.selectOptions(screen.getByLabelText("Cvik"), "Burpee")
  expect(screen.queryByLabelText("Dopomoc (kg)")).toBeNull()
  expect(screen.getByLabelText("Váha (kg)").value).toBe("60")
  expect(screen.queryByLabelText("S dopomocí (stroj, guma)")).toBeNull()
})

test("last time's help comes back, also when it was written as a weight", async () => {
  for (const weight of [-15, 15]) {
    const history = [{ id: 1, date: "2026-12-20", type: "other", exercises: [{ name: NAME, sets: 3, reps: 8, weight }] }]
    const { user } = setup({ history })
    await user.selectOptions(screen.getByLabelText("Cvik"), NAME)
    expect(screen.getByLabelText("Dopomoc (kg)").value).toBe("15")
    document.body.innerHTML = ""
  }
})

test("a pull-up can be helped, a bench press can't", async () => {
  const { user } = setup({ initialType: "pull" })
  await user.selectOptions(screen.getByLabelText("Cvik"), "Pull-up")
  await user.click(screen.getByLabelText("S dopomocí (stroj, guma)"))
  expect(screen.getByLabelText("Dopomoc (kg)")).toBeTruthy()
  await user.selectOptions(screen.getByLabelText("Cvik"), "Barbell Curl")
  expect(screen.queryByLabelText("S dopomocí (stroj, guma)")).toBeNull()
})

test("a typed name says it too", async () => {
  const { user } = setup()
  await user.click(screen.getByLabelText("Vlastní název cviku"))
  await user.type(screen.getByLabelText("Cvik"), "Assisted Ring Dip")
  expect(screen.getByLabelText("Dopomoc (kg)").value).toBe("20")
})
