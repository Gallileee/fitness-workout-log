import { describe, test, expect, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { withExerciseMuscle } from "../lib/preferences"
import MuscleVolume from "./MuscleVolume"

const TODAY = new Date(2026, 11, 3) // Thursday; week 30. 11. – 6. 12.
const workout = (date, ...exs) => ({ date, type: "push", exercises: exs })
const ex = (name, sets) => ({ name, sets, reps: 8, weight: 50 })

const row = (label) => screen.getAllByRole("listitem").find((li) => li.textContent.startsWith(label))

describe("MuscleVolume", () => {
  test("nothing this week or last: an empty state, no list", () => {
    render(<MuscleVolume workouts={[workout("2026-11-01", ex("Leg Press", 4))]} today={TODAY} />)
    expect(screen.getByText(/Tento ani minulý týden žádné série/)).toBeTruthy()
    expect(screen.queryByRole("list")).toBeNull()
  })

  test("a row per muscle with this week's sets, its zone and last week's number", () => {
    render(
      <MuscleVolume
        workouts={[
          workout("2026-12-01", ex("Bench Press (Barbell)", 6), ex("Pec Deck Fly", 6)),
          workout("2026-11-25", ex("Bench Press (Barbell)", 9)),
          workout("2026-12-02", ex("Bent Over Row (Barbell)", 3)),
        ]}
        today={TODAY}
      />
    )
    const list = screen.getByRole("list", { name: /Série na partii, tento týden \(po 30\. 11\. – ne 6\. 12\.\)/ })
    expect(within(list).getAllByRole("listitem")).toHaveLength(10)

    expect(row("Hrudník").textContent).toContain("12 sérií, v pásmu, minulý týden 9")
    expect(row("Hrudník").textContent).toContain("minule 9")
    expect(row("Triceps").textContent).toContain("3 série, pod pásmem, minulý týden 4,5")
    expect(row("Biceps").textContent).toContain("1,5 série, pod pásmem, minulý týden 0")
    expect(row("Biceps").textContent).toContain("minule –")
    expect(row("Hrudník").className).toContain("is-within")
    expect(row("Lýtka").className).toContain("is-below")
  })

  test("above the band", () => {
    render(<MuscleVolume workouts={[workout("2026-12-01", ex("Leg Curl (Lying)", 22))]} today={TODAY} />)
    expect(row("Hamstringy").textContent).toContain("22 sérií, nad pásmem")
    expect(row("Hamstringy").className).toContain("is-above")
  })

  test("names it can't place are named with their sets, so nothing is silently missing", () => {
    render(<MuscleVolume workouts={[workout("2026-12-01", ex("Cable Woodchop", 3), ex("Sled Push", 4), ex("Turkish Get-up", 5))]} today={TODAY} />)
    const list = screen.getByRole("list", { name: "Nezapočítáno, neznámá partie" })
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Turkish Get-up (5 sérií)",
      "Sled Push (4 série)",
      "Cable Woodchop (3 série)",
    ])
    // Without onAssign the card is read-only.
    expect(screen.queryByRole("combobox")).toBeNull()
  })
})

// The card with its assignments kept in state, like the app keeps them in the preferences.
function Assignable({ workouts, initial = {}, onAssign = () => {} }) {
  const [assigned, setAssigned] = useState(initial)
  return (
    <MuscleVolume
      workouts={workouts}
      today={TODAY}
      assigned={assigned}
      onAssign={(name, muscle) => {
        onAssign(name, muscle)
        setAssigned((map) => withExerciseMuscle(map, name, muscle))
      }}
    />
  )
}

describe("MuscleVolume: assigning a muscle by hand", () => {
  const log = [workout("2026-12-01", ex("Sled Push", 4), ex("Turkish Get-up", 5))]

  test("each unknown name has a select with the ten muscles and 'don't count'", () => {
    render(<Assignable workouts={log} />)
    const select = screen.getByRole("combobox", { name: "Partie pro Sled Push" })
    const options = within(select).getAllByRole("option").map((o) => o.textContent)
    expect(options[0]).toBe("Přiřadit partii…")
    expect(options).toContain("Kvadricepsy")
    expect(options.at(-1)).toBe("Nepočítat (kondice)")
    expect(options).toHaveLength(12)
  })

  test("choosing a muscle saves it, counts the sets and focuses the next unknown name", async () => {
    const onAssign = vi.fn()
    const user = userEvent.setup()
    render(<Assignable workouts={log} onAssign={onAssign} />)

    await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Turkish Get-up" }), "abs")
    expect(onAssign).toHaveBeenCalledWith("Turkish Get-up", "abs")
    expect(row("Břicho").textContent).toContain("5 sérií")
    expect(screen.queryByRole("combobox", { name: "Partie pro Turkish Get-up" })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Partie pro Sled Push" }))

    const assignedList = screen.getByRole("list", { name: "Přiřazeno ručně" })
    expect(within(assignedList).getByRole("listitem").textContent).toContain("Turkish Get-up: Břicho")
  })

  test("choosing for the bottom name focuses the one above it", async () => {
    const user = userEvent.setup()
    render(<Assignable workouts={log} />)
    await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Sled Push" }), "quads")
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Partie pro Turkish Get-up" }))
  })

  test("the last unknown name: focus goes to its undo button, and undo brings the select back", async () => {
    const onAssign = vi.fn()
    const user = userEvent.setup()
    render(<Assignable workouts={[workout("2026-12-01", ex("Sled Push", 4))]} onAssign={onAssign} />)

    await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Sled Push" }), "none")
    expect(screen.queryByRole("list", { name: "Nezapočítáno, neznámá partie" })).toBeNull()
    const undo = screen.getByRole("button", { name: "Zrušit přiřazení Sled Push" })
    expect(document.activeElement).toBe(undo)
    expect(screen.getByRole("list", { name: "Přiřazeno ručně" }).textContent).toContain("Sled Push: nepočítat")

    await user.click(undo)
    expect(onAssign).toHaveBeenLastCalledWith("Sled Push", "")
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Partie pro Sled Push" }))
    expect(screen.queryByRole("list", { name: "Přiřazeno ručně" })).toBeNull()
  })

  test("only assignments used in this or last week's log are listed", () => {
    render(<Assignable workouts={log} initial={{ "sled push": "quads", "farmer's walk": "back" }} />)
    const assignedList = screen.getByRole("list", { name: "Přiřazeno ručně" })
    expect(within(assignedList).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      expect.stringContaining("Sled Push: Kvadricepsy"),
    ])
  })
})

