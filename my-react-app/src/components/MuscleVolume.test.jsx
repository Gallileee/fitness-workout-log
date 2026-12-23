import { describe, test, expect, vi } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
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
    expect(screen.queryByRole("combobox", { name: /^Partie pro/ })).toBeNull()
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


describe("MuscleVolume: older weeks", () => {
  // TODAY is in the week 30. 11. – 6. 12.; the log goes back to the week of 16. 11.
  const log = [
    workout("2026-11-17", ex("Bench Press (Barbell)", 5)),
    workout("2026-11-24", ex("Bench Press (Barbell)", 8), ex("Sled Push", 3)),
    workout("2026-12-01", ex("Bench Press (Barbell)", 12)),
  ]
  const prev = () => screen.getByRole("button", { name: "Předchozí týden" })
  const next = () => screen.getByRole("button", { name: "Další týden" })

  test("this week: next is disabled, the label says so", () => {
    render(<MuscleVolume workouts={log} today={TODAY} />)
    expect(next().disabled).toBe(true)
    expect(prev().disabled).toBe(false)
    expect(screen.getByText(/^Tento týden ·/).getAttribute("aria-live")).toBe("polite")
    expect(screen.queryByRole("button", { name: "Tento týden" })).toBeNull()
  })

  test("going back shows that week against the one before it", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={log} today={TODAY} />)
    await user.click(prev())

    expect(screen.getByText(/^Minulý týden · po 23\. 11\. – ne 29\. 11\./)).toBeTruthy()
    expect(screen.getByRole("button", { name: "Tento týden" })).toBeTruthy()
    expect(screen.getByRole("list", { name: /Série na partii, týden po 23\. 11\. – ne 29\. 11\./ })).toBeTruthy()
    expect(row("Hrudník").textContent).toContain("8 sérií, pod pásmem, týden předtím 5")
    expect(row("Hrudník").textContent).toContain("minule 5")
    // That week's unknown names, which this week's view doesn't list.
    expect(screen.getByRole("list", { name: "Nezapočítáno, neznámá partie" }).textContent).toContain("Sled Push")
  })

  test("the oldest week disables 'previous' and moves the focus to 'next'", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={log} today={TODAY} />)
    await user.click(prev())
    await user.click(prev())

    expect(screen.getByText(/^Týden · po 16\. 11\. – ne 22\. 11\./)).toBeTruthy()
    expect(prev().disabled).toBe(true)
    expect(document.activeElement).toBe(next())
    expect(row("Hrudník").textContent).toContain("minule –")
  })

  test("back at this week the focus moves to 'previous'; 'Tento týden' jumps back from anywhere", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={log} today={TODAY} />)
    await user.click(prev())
    await user.click(next())
    expect(document.activeElement).toBe(prev())
    expect(next().disabled).toBe(true)

    await user.click(prev())
    await user.click(prev())
    await user.click(screen.getByRole("button", { name: "Tento týden" }))
    expect(screen.getByText(/^Tento týden ·/)).toBeTruthy()
    expect(document.activeElement).toBe(prev())
  })

  test("nothing in the last two weeks but an older log: the empty text keeps the way back", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={[workout("2026-11-03", ex("Leg Press", 4))]} today={TODAY} />)
    expect(screen.getByText(/Tento ani minulý týden žádné série/)).toBeTruthy()
    expect(screen.queryByRole("list")).toBeNull()

    await user.click(prev())
    await user.click(prev())
    expect(screen.getByText(/V tomto ani předchozím týdnu žádné série/)).toBeTruthy()
    await user.click(prev())
    expect(row("Kvadricepsy").textContent).toContain("minule 4")
  })

  test("an empty log: only the empty text, no week label", () => {
    render(<MuscleVolume workouts={[]} today={TODAY} />)
    expect(screen.getByText(/Tento ani minulý týden žádné série/)).toBeTruthy()
    expect(screen.queryByText(/^Tento týden ·/)).toBeNull()
  })

  test("older workouts deleted while an old week is shown: back to this week", async () => {
    const user = userEvent.setup()
    const thisWeekOnly = [workout("2026-12-01", ex("Leg Press", 4))]
    const { rerender } = render(<MuscleVolume workouts={log} today={TODAY} />)
    await user.click(prev())
    rerender(<MuscleVolume workouts={thisWeekOnly} today={TODAY} />)
    expect(screen.getByText(/^Tento týden ·/)).toBeTruthy()
    expect(row("Kvadricepsy").textContent).toContain("4 série")
  })

  test("a log that starts this week has no picker", () => {
    render(<MuscleVolume workouts={[workout("2026-12-01", ex("Leg Press", 4))]} today={TODAY} />)
    expect(screen.queryByRole("button", { name: "Předchozí týden" })).toBeNull()
  })

  test("a name assigned in an older week counts there and this week too", async () => {
    const user = userEvent.setup()
    render(<Assignable workouts={[...log, workout("2026-12-02", ex("Sled Push", 2))]} />)
    await user.click(prev())
    await user.selectOptions(screen.getByRole("combobox", { name: "Partie pro Sled Push" }), "quads")
    expect(row("Kvadricepsy").textContent).toContain("3 série")
    expect(screen.getByRole("list", { name: "Přiřazeno ručně" }).textContent).toContain("Sled Push: Kvadricepsy")

    await user.click(next())
    expect(row("Kvadricepsy").textContent).toContain("2 série, pod pásmem, minulý týden 3")
  })
})

test("the table has every muscle's eight weeks, with the band said in words", async () => {
  const workouts = [
    workout("2026-11-10", ex("Leg Press", 3)),
    workout("2026-11-24", ex("Leg Press", 12)),
    workout("2026-12-01", ex("Leg Press", 21), ex("Barbell Curl", 4)),
  ]
  render(<MuscleVolume workouts={workouts} today={TODAY} />)
  const table = within(screen.getByRole("table", { name: /^Všechny partie za 8 týdnů/ }))
  expect(table.getAllByRole("columnheader").slice(1).map((th) => th.lastChild.textContent)).toEqual(
    ["12. 10.", "19. 10.", "26. 10.", "2. 11.", "9. 11.", "16. 11.", "23. 11.", "30. 11."].map((d) => `Týden od ${d}`),
  )
  expect(table.getAllByRole("rowheader")).toHaveLength(10)
  const cells = (name) => within(table.getByRole("rowheader", { name }).closest("tr")).getAllByRole("cell").map((td) => td.textContent)
  const none = "–bez záznamu"
  expect(cells("Kvadricepsy")).toEqual([none, none, none, none, "3", "0", "12, v pásmu", "21, nad pásmem"])
  expect(cells("Biceps")).toEqual([none, none, none, none, "0", "0", "0", "4"])

  // It follows the week the card shows, like the bars above it.
  await userEvent.setup().click(screen.getByRole("button", { name: "Předchozí týden" }))
  expect(cells("Kvadricepsy").at(-1)).toBe("12, v pásmu")
})

describe("MuscleVolume: eight-week trend", () => {
  // TODAY is in the week 30. 11. – 6. 12.; eight weeks go back to the week of 12. 10.
  const log = [
    workout("2026-11-04", ex("Leg Press", 3)), // first logged set: week of 2. 11.
    workout("2026-11-18", ex("Bench Press (Barbell)", 10), ex("Leg Press", 4)),
    workout("2026-11-25", ex("Bench Press (Barbell)", 6), ex("Sled Push", 2)),
    workout("2026-12-01", ex("Leg Press", 12), ex("Bench Press (Barbell)", 4)),
  ]
  const trendList = () => screen.getByRole("list", { name: /za 8 týdnů$/ })
  const weeks = () => within(trendList()).getAllByRole("listitem").map((li) => li.querySelector(".visually-hidden").textContent)
  const trendSelect = () => screen.getByRole("combobox", { name: "Trend partie" })
  const nameButton = (label) => screen.getByRole("button", { name: label })

  test("by default the muscle with the most sets this week, eight weeks oldest first, empty before the first set", () => {
    render(<MuscleVolume workouts={log} today={TODAY} />)
    expect(trendSelect().value).toBe("quads")
    expect(trendList().getAttribute("aria-label")).toBe("Série na partii Kvadricepsy za 8 týdnů")
    expect(weeks()).toEqual([
      "Týden od 12. 10.: bez záznamu",
      "Týden od 19. 10.: bez záznamu",
      "Týden od 26. 10.: bez záznamu",
      "Týden od 2. 11.: 3 série, pod pásmem",
      "Týden od 9. 11.: 0 sérií, pod pásmem",
      "Týden od 16. 11.: 4 série, pod pásmem",
      "Týden od 23. 11.: 0 sérií, pod pásmem",
      "Týden od 30. 11.: 12 sérií, v pásmu",
    ])
    const items = within(trendList()).getAllByRole("listitem")
    expect(items[0].className).toContain("is-empty")
    expect(items[0].querySelector(".muscle-trend-bar")).toBeNull()
    expect(items[0].textContent).toContain("–")
    expect(items[4].className).toContain("is-below")
    expect(items[4].querySelector(".muscle-trend-bar")).not.toBeNull()
    expect(items[7].className).toContain("is-within")
    expect(items[7].className).toContain("is-shown")
    expect(items.filter((li) => li.className.includes("is-shown"))).toHaveLength(1)
    expect(nameButton("Kvadricepsy").getAttribute("aria-pressed")).toBe("true")
    expect(nameButton("Hrudník").getAttribute("aria-pressed")).toBe("false")
  })

  test("bars are scaled to the band's room (25 sets) or the biggest week; the band sits at 10–20", () => {
    render(<MuscleVolume workouts={log} today={TODAY} />)
    const bars = within(trendList()).getAllByRole("listitem").map((li) => li.querySelector(".muscle-trend-bar")?.style.height)
    expect(bars[7]).toBe("48%") // 12 of 25
    expect(Number(trendList().style.getPropertyValue("--band-top"))).toBeCloseTo(0.2) // 20 of 25 from the bottom
    expect(Number(trendList().style.getPropertyValue("--band-height"))).toBeCloseTo(0.4)

    cleanup()
    render(<MuscleVolume workouts={[workout("2026-12-01", ex("Leg Press", 40))]} today={TODAY} />)
    expect(within(trendList()).getAllByRole("listitem")[7].querySelector(".muscle-trend-bar").style.height).toBe("100%")
    expect(Number(trendList().style.getPropertyValue("--band-top"))).toBeCloseTo(0.5)
  })

  test("the select picks another muscle; secondary sets count half", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={log} today={TODAY} />)
    await user.selectOptions(trendSelect(), "triceps")
    expect(trendList().getAttribute("aria-label")).toBe("Série na partii Triceps za 8 týdnů")
    expect(weeks().slice(5)).toEqual([
      "Týden od 16. 11.: 5 sérií, pod pásmem",
      "Týden od 23. 11.: 3 série, pod pásmem",
      "Týden od 30. 11.: 2 série, pod pásmem",
    ])
    expect(nameButton("Triceps").getAttribute("aria-pressed")).toBe("true")
    expect(nameButton("Kvadricepsy").getAttribute("aria-pressed")).toBe("false")
  })

  test("tapping a muscle's name picks it, also from the keyboard", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={log} today={TODAY} />)
    await user.click(nameButton("Hrudník"))
    expect(trendSelect().value).toBe("chest")
    expect(weeks()[5]).toBe("Týden od 16. 11.: 10 sérií, v pásmu")

    nameButton("Triceps").focus()
    await user.keyboard("{Enter}")
    expect(trendSelect().value).toBe("triceps")
    await user.tab()
    await user.keyboard(" ")
    expect(trendSelect().value).toBe("back")
    expect(nameButton("Triceps").getAttribute("aria-controls")).toBe(trendList().parentElement.id)
  })

  test("hand-assigned names count in the trend like in the rows", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={log} today={TODAY} assigned={{ "sled push": "glutes" }} />)
    await user.selectOptions(trendSelect(), "glutes")
    expect(weeks()[6]).toBe("Týden od 23. 11.: 2 série, pod pásmem")
  })

  test("the trend ends with the week the picker shows and keeps the picked muscle", async () => {
    const user = userEvent.setup()
    render(<MuscleVolume workouts={log} today={TODAY} />)
    await user.click(nameButton("Hrudník"))
    await user.click(screen.getByRole("button", { name: "Předchozí týden" }))
    expect(trendSelect().value).toBe("chest")
    expect(weeks()[0]).toBe("Týden od 5. 10.: bez záznamu")
    expect(weeks()[7]).toBe("Týden od 23. 11.: 6 sérií, pod pásmem")
  })

  test("a tie for the most sets: the first muscle in the card's order", () => {
    render(<MuscleVolume workouts={[workout("2026-12-01", ex("Leg Curl (Lying)", 3), ex("Barbell Curl", 3))]} today={TODAY} />)
    expect(trendSelect().value).toBe("biceps")
  })

  test("no trend in the empty state", () => {
    render(<MuscleVolume workouts={[workout("2026-11-01", ex("Leg Press", 4))]} today={TODAY} />)
    expect(screen.queryByRole("combobox", { name: "Trend partie" })).toBeNull()
  })
})
