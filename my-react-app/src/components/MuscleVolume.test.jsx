import { describe, test, expect } from "vitest"
import { render, screen, within } from "@testing-library/react"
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

  test("names it can't place are named, so nothing is silently missing", () => {
    render(<MuscleVolume workouts={[workout("2026-12-01", ex("Cable Woodchop", 3), ex("Sled Push", 4), ex("Turkish Get-up", 5))]} today={TODAY} />)
    expect(screen.getByText("Nezapočítáno, neznámá partie: Turkish Get-up (5 sérií), Sled Push (4 série), Cable Woodchop (3 série)")).toBeTruthy()
  })
})
