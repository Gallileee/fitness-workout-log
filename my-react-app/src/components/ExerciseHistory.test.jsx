import { describe, expect, test, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import ExerciseHistory from "./ExerciseHistory"
import ExerciseName from "./ExerciseName"
import { standingRecords } from "../lib/records"

const ex = (name, sets, reps, weight) => ({ name, sets, reps, weight })
const SQUATS = [
  { id: 2, date: "2026-12-08", type: "legs", exercises: [ex("Squat", 3, 5, 105), ex("Squat", 1, 8, 90)] },
  { id: 1, date: "2026-12-01", type: "legs", exercises: [{ name: "Squat", sets: 0, warmupSets: 1, reps: 10, weight: 20 }, ex("Squat", 3, 5, 100)] },
]

function open(props) {
  const workouts = props?.workouts ?? SQUATS
  const onClose = vi.fn()
  const view = render(<ExerciseHistory name="Squat" units="metric" workouts={workouts} records={standingRecords(workouts)} onClose={onClose} {...props} />)
  return { user: userEvent.setup(), onClose, dialog: within(screen.getByRole("dialog", { name: props?.name ?? "Squat" })), ...view }
}
const rows = (dialog) => dialog.getAllByRole("row").slice(1).map((row) => [...row.children].map((cell) => cell.textContent.replaceAll("\u00a0", " ")))
const sessions = (dialog) => within(dialog.getByRole("list", { name: "Tréninky" })).getAllByRole("listitem")

describe("ExerciseHistory", () => {
  test("shows the best sets, the chart and every session with its warm-ups and record", () => {
    const { dialog } = open()
    dialog.getByText("2 tréninky, první út 1. 12. 2026")
    expect(rows(dialog)).toEqual([
      ["105 kg", "5", "út 8. 12. 2026"],
      ["90 kg", "8", "út 8. 12. 2026"],
    ])
    dialog.getByRole("img", { name: /^Odhad 1RM pro Squat/ })
    dialog.getByText("122,5 kg")
    dialog.getByText("+5,8 kg")
    const [newest, oldest] = sessions(dialog).map((item) => item.textContent.replaceAll("\u00a0", " "))
    expect(newest).toMatch(/út 8\. 12\. 2026.*Rekord.*3×5 · 105 kg \+ 1×8 · 90 kg/)
    expect(oldest).toMatch(/út 1\. 12\. 2026.*3×5 · 100 kg.*Rozcvička: 1×10 · 20 kg/)
  })

  test("in pounds", () => {
    const { dialog } = open({ units: "imperial" })
    expect(rows(dialog)[0][0]).toBe("231,5 lb")
  })

  test("without a weight there is no chart, and one session has no trend either", () => {
    const { dialog } = open({ name: "Pull-up", workouts: [{ id: 1, date: "2026-12-01", type: "pull", exercises: [ex("Pull-up", 3, 8, 0)] }] })
    dialog.getByText("1 trénink, út 1. 12. 2026")
    expect(rows(dialog)).toEqual([["bez zátěže", "8", "út 1. 12. 2026"]])
    expect(dialog.queryByRole("img")).toBeNull()
  })

  test("only warm-ups: the session is there, best sets are not", () => {
    const { dialog } = open({ workouts: [{ ...SQUATS[1], exercises: SQUATS[1].exercises.slice(0, 1) }] })
    expect(dialog.queryByRole("table")).toBeNull()
    expect(sessions(dialog)).toHaveLength(1)
  })

  test("a long history shows ten sessions and adds more", async () => {
    const workouts = Array.from({ length: 25 }, (_, i) => ({ ...SQUATS[0], id: i, date: `2026-11-${String(i + 1).padStart(2, "0")}` }))
    const { user, dialog } = open({ workouts })
    expect(sessions(dialog)).toHaveLength(10)
    await user.click(dialog.getByRole("button", { name: "Zobrazit další (10 z 15)" }))
    expect(sessions(dialog)).toHaveLength(20)
    await user.click(dialog.getByRole("button", { name: "Zobrazit další (5 z 5)" }))
    expect(sessions(dialog)).toHaveLength(25)
    expect(dialog.queryByRole("button", { name: /Zobrazit další/ })).toBeNull()
  })

  test("a stuck lift gets the lighter workout to try, one that moves gets nothing", () => {
    const days = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]
    const workouts = days.map((date, id) => ({ id, date, type: "legs", exercises: [ex("Squat", 4, 6, 87.5)] })).reverse()
    const { dialog, rerender } = open({ workouts, today: new Date(2026, 11, 2) })
    const text = dialog.getByText(/bez zlepšení/).textContent.replaceAll("\u00a0", " ")
    expect(text).toBe("4 tréninky po sobě bez zlepšení, naposledy to šlo nahoru po 2. 11. 2026. Zkus jednou lehčí trénink, 3×6 · 77,5 kg, a pak se vrať k tomu, co děláš teď.")
    rerender(<ExerciseHistory name="Squat" units="metric" workouts={workouts} today={new Date(2027, 1, 2)} onClose={() => {}} />)
    expect(dialog.queryByText(/bez zlepšení/)).toBeNull()
  })

  test("says so when its last workout is gone", () => {
    const { dialog } = open({ workouts: [] })
    dialog.getByText("V historii už tenhle cvik není.")
  })

  test("closes with the button", async () => {
    const { user, dialog, onClose } = open()
    await user.click(dialog.getByRole("button", { name: "Zavřít historii" }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

test("ExerciseName is a button only where it can open something", () => {
  const onOpen = vi.fn()
  const { rerender } = render(<ExerciseName name="Squat" onOpen={onOpen} />)
  screen.getByRole("button", { name: "Squat" }).click()
  expect(onOpen).toHaveBeenCalledWith("Squat")
  rerender(<ExerciseName name="Squat" />)
  expect(screen.queryByRole("button")).toBeNull()
  screen.getByText("Squat")
  rerender(<ExerciseName name=" " onOpen={onOpen} />)
  expect(screen.queryByRole("button")).toBeNull()
})
