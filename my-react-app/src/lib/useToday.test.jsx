import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { useToday } from "./useToday"

let renders = 0
function Day() {
  renders++
  return <p>{useToday()}</p>
}

beforeEach(() => {
  renders = 0
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 27, 23, 50))
})
afterEach(() => vi.useRealTimers())

test("the day changes at midnight by itself, and nothing renders before", () => {
  render(<Day />)
  act(() => vi.advanceTimersByTime(9 * 60_000))
  expect(screen.getByText("2026-12-27")).toBeTruthy()
  expect(renders).toBe(1)
  act(() => vi.advanceTimersByTime(90_000))
  expect(screen.getByText("2026-12-28")).toBeTruthy()
  expect(renders).toBe(2)
})

test("a page looked at again the next day shows that day at once", () => {
  render(<Day />)
  vi.setSystemTime(new Date(2026, 11, 28, 7, 0))
  act(() => document.dispatchEvent(new Event("visibilitychange")))
  expect(screen.getByText("2026-12-28")).toBeTruthy()
})
