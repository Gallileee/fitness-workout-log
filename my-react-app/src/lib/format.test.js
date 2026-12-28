import { afterEach, describe, expect, test, vi } from "vitest"
import { formatNumber, formatShortDate, formatWorkoutDate } from "./format"
import { toIsoDate } from "./adherence"

afterEach(() => vi.restoreAllMocks())

describe("dates", () => {
  test("are the same as toLocaleDateString gives, every day over a change of year and of daylight saving", () => {
    const day = { day: "numeric", month: "numeric" }
    for (let i = 0; i < 400; i++) {
      const date = new Date(2026, 0, 1 + i)
      const iso = toIsoDate(date)
      expect(formatShortDate(iso)).toBe(date.toLocaleDateString("cs-CZ", day))
      expect(formatWorkoutDate(iso)).toBe(date.toLocaleDateString("cs-CZ", { ...day, weekday: "short" }))
      expect(formatWorkoutDate(iso, { withYear: true })).toBe(
        date.toLocaleDateString("cs-CZ", { ...day, weekday: "short", year: "numeric" }),
      )
    }
  })

  test("a value that isn't a date stays as it is", () => {
    expect(formatWorkoutDate("2026-02-31")).toBe("2026-02-31")
    expect(formatWorkoutDate("")).toBe("Bez data")
    expect(formatWorkoutDate(null)).toBe("Bez data")
  })
})

describe("numbers", () => {
  test("are the same as toLocaleString gives", () => {
    for (const locale of ["cs-CZ", "en-US", undefined]) {
      for (const decimals of [0, 1, 2]) {
        for (const value of [0, 0.05, 2.5, 82.25, 999.95, 1234.5, 1234567.891, -3.3]) {
          expect(formatNumber(value, decimals, locale)).toBe(value.toLocaleString(locale, { maximumFractionDigits: decimals }))
        }
      }
    }
  })
})

test("a long log makes no formatter per workout", () => {
  formatNumber(1, 1, "cs-CZ")
  const made = [vi.spyOn(Intl, "NumberFormat"), vi.spyOn(Intl, "DateTimeFormat")]
  const slow = [vi.spyOn(Date.prototype, "toLocaleDateString"), vi.spyOn(Number.prototype, "toLocaleString")]
  for (let i = 0; i < 500; i++) {
    formatWorkoutDate("2026-10-26", { withYear: i % 2 === 0 })
    formatNumber(i, 1, "cs-CZ")
  }
  for (const spy of [...made, ...slow]) expect(spy).not.toHaveBeenCalled()
})
