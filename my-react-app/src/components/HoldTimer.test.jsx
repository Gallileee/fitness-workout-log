import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import WorkoutForm from "./WorkoutForm"

const plank = { id: 1, name: "Plank", sets: 2, reps: 45, weight: 0, timed: true }
const timer = () => ({ start: vi.fn(), stop: vi.fn(), running: false, remaining: 0 })
let saved
beforeEach(() => {
  vi.useFakeTimers()
  saved = vi.fn()
})
afterEach(() => vi.useRealTimers())

function setup(exercises = [plank]) {
  const restTimer = timer()
  render(<WorkoutForm initialDate="2026-12-30" initialExercises={exercises} restTimer={restTimer} restSeconds={60} onSave={saved} onCancel={() => {}} />)
  return restTimer
}
const press = (name) => fireEvent.click(screen.getByRole("button", { name }))
const pass = (seconds) => act(() => vi.advanceTimersByTime(seconds * 1000))
const clock = () => screen.getByRole("timer", { name: "Zbývá" }).textContent
const sets = () => {
  press("Uložit trénink")
  return saved.mock.calls.at(-1)[0].exercises.map((ex) => [ex.sets, ex.reps, ex.timed])
}

test("gets ready, counts, ticks the set off and starts the rest", () => {
  const rest = setup()
  press("Odpočítat 45 s, Plank")
  expect(rest.stop).toHaveBeenCalled()
  expect(screen.getByText("Připrav se")).toBeTruthy()
  expect(clock()).toBe("0:05")
  pass(5)
  expect(screen.getByText("Drž")).toBeTruthy()
  expect(clock()).toBe("0:45")
  pass(44)
  expect(clock()).toBe("0:01")
  expect(rest.start).not.toHaveBeenCalled()
  pass(1)
  expect(rest.start).toHaveBeenCalledExactlyOnceWith(60)
  expect(screen.getByRole("button", { name: "Série 2 hotová, Plank" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Odpočítat 45 s, Plank" })).toBeTruthy()
  expect(sets()).toEqual([[2, 45, true]])
})

test("ended earlier, the set gets the time it was", () => {
  const rest = setup()
  press("Odpočítat 45 s, Plank")
  expect(screen.queryByRole("button", { name: "Dost, zapsat" })).toBeNull() // nothing to write down yet
  pass(5 + 38)
  press("Dost, zapsat")
  expect(rest.start).toHaveBeenCalledTimes(1)
  expect(sets()).toEqual([[1, 38, true], [1, 45, true]])
  pass(60)
  expect(rest.start).toHaveBeenCalledTimes(1)
})

test("cancelled, nothing is written down, not even later", () => {
  const rest = setup()
  press("Odpočítat 45 s, Plank")
  pass(20)
  press("Zrušit odpočet")
  pass(60)
  expect(rest.start).not.toHaveBeenCalled()
  expect(sets()).toEqual([[2, 45, true]])
  expect(screen.getByRole("button", { name: "Série 1 hotová, Plank" })).toBeTruthy()
})

test("the set ticked off by hand ends the count", () => {
  const rest = setup()
  press("Odpočítat 45 s, Plank")
  pass(10)
  press("Série 1 hotová, Plank")
  expect(screen.queryByRole("timer", { name: "Zbývá" })).toBeNull()
  pass(60)
  expect(rest.start).toHaveBeenCalledTimes(1)
})

test("none for repetitions, and none once all is done", () => {
  setup([{ ...plank, timed: undefined }, { ...plank, id: 2, name: "Hang", sets: 1 }])
  expect(screen.queryByRole("button", { name: "Odpočítat 45 s, Plank" })).toBeNull()
  press("Série 1 hotová, Hang")
  expect(screen.queryByRole("button", { name: /^Odpočítat/ })).toBeNull()
})

test("the focus isn't lost", () => {
  setup()
  screen.getByRole("button", { name: "Odpočítat 45 s, Plank" }).focus()
  press("Odpočítat 45 s, Plank")
  expect(document.activeElement.getAttribute("aria-label")).toBe("Zrušit odpočet")
  press("Zrušit odpočet")
  expect(document.activeElement.textContent).toBe("Odpočítat 45 s")
  press("Odpočítat 45 s, Plank")
  pass(50)
  expect(document.activeElement.textContent).toBe("Série 2 hotová")
})
