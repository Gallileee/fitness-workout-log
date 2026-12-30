import { expect, test } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutForm from "./WorkoutForm"

const history = [
  { id: 1, date: "2026-12-20", type: "push", exercises: [{ name: "Landmine Press", sets: 4, reps: 9, weight: 35 }] },
  { id: 2, date: "2026-12-21", type: "pull", exercises: [{ name: "Row", sets: 5, reps: 7, weight: 70 }] },
]
function setup(props) {
  render(<WorkoutForm initialDate="2026-12-30" initialType="push" history={history} onSave={() => {}} onCancel={() => {}} {...props} />)
  return userEvent.setup()
}
const exercise = () => screen.getByLabelText("Cvik")
const values = () => ["Série", "Opakování", "Váha (kg)"].map((label) => screen.getByLabelText(label).value)

test("own exercises are in the list, with last time's numbers", async () => {
  const user = setup()
  expect(within(screen.getByRole("group", { name: "Tvoje cviky" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["Landmine Press"])
  await user.selectOptions(exercise(), "Landmine Press")
  expect(values()).toEqual(["4", "9", "35"])
})

test("a full body workout offers every type", () => {
  setup({ initialType: "fullbody" })
  expect(within(exercise()).getAllByRole("group").map((g) => g.label)).toEqual(["Push", "Pull", "Legs", "Core", "Other"])
})

test("a typed name of a known exercise gets its numbers, and loses them when it becomes another", async () => {
  const user = setup()
  await user.click(screen.getByLabelText("Vlastní název cviku"))
  await user.type(exercise(), "row")
  expect(values()).toEqual(["5", "7", "70"])
  await user.type(exercise(), "ing")
  expect(values()).toEqual(["3", "10", "60"])
})

test("it is added in the spelling it has", async () => {
  const user = setup()
  await user.click(screen.getByLabelText("Vlastní název cviku"))
  await user.type(exercise(), " row ")
  await user.click(screen.getByRole("button", { name: "Přidat cvik" }))
  expect(screen.getByRole("button", { name: "Odebrat Row" })).toBeTruthy()
})

test("changed numbers stay when only a space is typed after the name", async () => {
  const user = setup()
  await user.click(screen.getByLabelText("Vlastní název cviku"))
  await user.type(exercise(), "row")
  await user.clear(screen.getByLabelText("Opakování"))
  await user.type(screen.getByLabelText("Opakování"), "6")
  await user.type(exercise(), " ")
  expect(values()).toEqual(["5", "6", "70"])
})

test("another name of a known exercise is noticed", async () => {
  const user = setup()
  await user.click(screen.getByLabelText("Vlastní název cviku"))
  await user.type(exercise(), "Barbell Bench Press")
  const hint = screen.getByText(/^Nemyslíš Bench Press \(Barbell\)\?/).parentElement
  await user.click(within(hint).getByRole("button", { name: "Použít" }))
  expect(exercise().value).toBe("Bench Press (Barbell)")
  expect(screen.queryByText(/^Nemyslíš/)).toBeNull()
})

test("a new name stays as it was typed", async () => {
  const user = setup()
  await user.click(screen.getByLabelText("Vlastní název cviku"))
  await user.type(exercise(), "Zercher Carry Thing")
  await user.tab()
  expect(exercise().value).toBe("Zercher Carry Thing")
})
