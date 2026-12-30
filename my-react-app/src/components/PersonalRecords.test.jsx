import { expect, test } from "vitest"
import { render, screen } from "@testing-library/react"
import PersonalRecords from "./PersonalRecords"

test("a lift that is stuck is marked, but only while it is being trained", () => {
  const days = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]
  const workouts = days.map((date, i) => ({
    id: i,
    date,
    type: "push",
    exercises: [{ name: "Bench Press", sets: 3, reps: 5, weight: 80 }, { name: "Squat", sets: 3, reps: 5, weight: 100 + 2.5 * i }],
  }))
  const { rerender } = render(<PersonalRecords workouts={workouts} log={workouts} units="metric" today={new Date(2026, 11, 2)} />)
  expect(screen.getByRole("rowheader", { name: /Bench Press/ }).textContent).toBe("Bench Press Stojí")
  expect(screen.getByRole("rowheader", { name: /Squat/ }).textContent).toBe("Squat")

  // A filtered table still judges the lift by the whole log.
  rerender(<PersonalRecords workouts={workouts.slice(0, 2)} log={workouts} units="metric" today={new Date(2026, 11, 2)} />)
  screen.getByText("Stojí")
  rerender(<PersonalRecords workouts={workouts} log={workouts} units="metric" today={new Date(2027, 0, 15)} />)
  expect(screen.queryByText("Stojí")).toBeNull()
})
