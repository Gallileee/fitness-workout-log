import { expect, test, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import TrainingCalendar from "./TrainingCalendar"

const today = new Date(2026, 11, 30) // Wednesday
const LOG = ["2026-12-14", "2026-12-28"].map((date, id) => ({ id, date, type: id ? "legs" : "push", exercises: [{ name: "Squat", sets: 4, reps: 5, weight: 100 }] }))
const plain = (element) => element.textContent.replaceAll("\u00a0", " ")

function setup(workouts = LOG) {
  const onShowDay = vi.fn()
  const { container } = render(<TrainingCalendar workouts={workouts} today={today} units="metric" onShowDay={onShowDay} />)
  return { user: userEvent.setup(), onShowDay, line: () => plain(container.querySelector(".calendar-line")), focused: () => document.activeElement.getAttribute("aria-label") }
}

test("says how often, then what was done on a chosen day, and shows it in the list", async () => {
  const { user, onShowDay, line } = setup()
  expect(line()).toBe("2 tréninky, 0,8 týdně. Nejdéle 13 dní bez tréninku.")
  await user.click(screen.getByRole("button", { name: /^po 28\. 12\. 2026: Legs/ }))
  expect(line()).toBe("po 28. 12. 2026: Legs, 4 série, 2 000 kg")
  await user.click(screen.getByRole("button", { name: "Ukázat v seznamu" }))
  expect(onShowDay).toHaveBeenCalledWith("2026-12-28")
  // Again: not chosen any more.
  const day = screen.getByRole("button", { name: /^po 28\. 12\. 2026: Legs/ })
  await user.click(day)
  fireEvent.pointerLeave(day.closest(".calendar-grid"))
  expect(line()).toContain("2 tréninky")
})

test("the mouse over a day shows it for that moment, a day without training has nothing to open", async () => {
  const { user, line } = setup()
  const day = screen.getByRole("button", { name: "út 29. 12. 2026: bez tréninku" })
  fireEvent.pointerEnter(day, { pointerType: "mouse" })
  expect(line()).toBe("út 29. 12. 2026: bez tréninku")
  fireEvent.pointerLeave(day.closest(".calendar-grid"))
  expect(line()).toContain("2 tréninky")
  await user.click(day)
  expect(screen.queryByRole("button", { name: "Ukázat v seznamu" })).toBeNull()
})

test("one stop for Tab, and arrows from day to day that stay inside", async () => {
  const { user, focused, line } = setup()
  await user.tab()
  expect(focused()).toMatch(/^st 30\. 12\. 2026/)
  await user.keyboard("{ArrowDown}{ArrowRight}") // tomorrow and next week aren't there
  expect(focused()).toMatch(/^st 30\. 12\. 2026/)
  await user.keyboard("{Alt>}{ArrowLeft}{/Alt}")
  expect(focused()).toMatch(/^st 30\. 12\. 2026/)
  await user.keyboard("{ArrowUp}{ArrowUp}{ArrowLeft}{ArrowLeft}")
  expect(focused()).toMatch(/^po 14\. 12\. 2026/)
  expect(line()).toMatch(/^po 14\. 12\. 2026: Push/)
  await user.tab()
  expect(focused()).toBeNull() // the button under it
  expect(document.activeElement.textContent).toBe("Ukázat v seznamu")
  await user.keyboard("{Shift>}{Tab}{/Shift}{Home}")
  expect(screen.getAllByRole("button")[0]).toBe(document.activeElement)
  await user.keyboard("{End}")
  expect(focused()).toMatch(/^st 30\. 12\. 2026/)
})

test("without a workout it says so", () => {
  expect(setup([]).line()).toMatch(/^Za posledních \d+ týdnů žádný trénink\.$/)
})
