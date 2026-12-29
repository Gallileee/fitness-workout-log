import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import {
  remainingSeconds,
  formatClock,
  restSecondsFromPreference,
  signalRestDone,
  readRest,
  REST_KEY,
  useRestTimer,
} from "./restTimer"
import RestTimer from "../components/RestTimer"

describe("remainingSeconds", () => {
  test("rounds up, so a started 90 s timer shows 1:30 for its first second", () => {
    expect(remainingSeconds(90_000, 0)).toBe(90)
    expect(remainingSeconds(90_000, 800)).toBe(90)
    expect(remainingSeconds(90_000, 1_000)).toBe(89)
    expect(remainingSeconds(90_000, 89_001)).toBe(1)
  })

  test("is never negative", () => {
    expect(remainingSeconds(1_000, 1_000)).toBe(0)
    expect(remainingSeconds(1_000, 60_000)).toBe(0)
  })
})

describe("formatClock", () => {
  test("formats minutes and zero-padded seconds", () => {
    expect([90, 5, 60, 600, 0, -3].map(formatClock)).toEqual(["1:30", "0:05", "1:00", "10:00", "0:00", "0:00"])
  })
})

describe("restSecondsFromPreference", () => {
  test("turns the setting into seconds, or null when off", () => {
    expect(restSecondsFromPreference("90")).toBe(90)
    expect(restSecondsFromPreference("off")).toBeNull()
    expect(restSecondsFromPreference(undefined)).toBeNull()
    expect(restSecondsFromPreference("-5")).toBeNull()
  })
})

describe("signalRestDone", () => {
  test("vibrates where supported and never throws", () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true })
    expect(() => signalRestDone()).not.toThrow() // jsdom has no AudioContext
    expect(vibrate).toHaveBeenCalledOnce()
    delete navigator.vibrate
    expect(() => signalRestDone()).not.toThrow()
  })

  test("doesn't vibrate before the user has interacted with the page", () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true })
    Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: false }, configurable: true })
    signalRestDone()
    expect(vibrate).not.toHaveBeenCalled()
    delete navigator.vibrate
    delete navigator.userActivation
  })
})

// The hook and the component together, with a fake clock.
function Harness({ onDone }) {
  const timer = useRestTimer({ onDone })
  return <RestTimer timer={timer} defaultSeconds={90} />
}

describe("useRestTimer + RestTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  // fireEvent instead of user-event: clicks are synchronous, so they don't
  // wait on timers that the fake clock controls.
  const setup = (onDone = vi.fn()) => {
    render(<Harness onDone={onDone} />)
    return { onDone }
  }
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }))
  const clock = () => screen.getByRole("timer").textContent
  const advance = (ms) => act(() => vi.advanceTimersByTime(ms))

  test("counts down from the default and signals when done", () => {
    const { onDone } = setup()
    click("Pauza 1:30")
    expect(clock()).toBe("1:30")

    advance(1_000)
    expect(clock()).toBe("1:29")
    advance(59_000)
    expect(clock()).toBe("0:30")
    expect(onDone).not.toHaveBeenCalled()

    advance(30_000)
    expect(screen.queryByRole("timer")).toBeNull()
    expect(screen.getByRole("status").textContent).toContain("Pauza skončila")
    expect(onDone).toHaveBeenCalledOnce()

    // Done stays until dismissed; afterwards it can be started again.
    advance(10_000)
    expect(onDone).toHaveBeenCalledOnce()
    click("OK")
    expect(screen.getByRole("button", { name: "Pauza 1:30" })).toBeTruthy()
  })

  test("+30 s extends and stop cancels without signalling", () => {
    const { onDone } = setup()
    click("Pauza 1:30")
    advance(20_000)
    click("Prodloužit pauzu o 30 sekund")
    expect(clock()).toBe("1:40")
    advance(10_000)
    expect(clock()).toBe("1:30")

    click("Zastavit pauzu")
    expect(screen.queryByRole("timer")).toBeNull()
    advance(120_000)
    expect(onDone).not.toHaveBeenCalled()
  })

  test("ends on time even if the repeating check never runs (long-hidden tab)", () => {
    // Chrome may run repeating timers in a long-hidden tab only once a minute;
    // a one-off timer for the end itself still fires on time.
    vi.spyOn(globalThis, "setInterval").mockImplementation(() => 0)
    const { onDone } = setup()
    click("Pauza 1:30")
    click("Prodloužit pauzu o 30 sekund") // moves the end, so the one-off timer too
    advance(119_000)
    expect(onDone).not.toHaveBeenCalled()
    advance(1_100)
    expect(onDone).toHaveBeenCalledOnce()
    expect(screen.getByRole("status").textContent).toContain("Pauza skončila")
  })

  test("signals once when the repeating check and the end timer both fire", () => {
    const { onDone } = setup()
    click("Pauza 1:30")
    advance(95_000)
    expect(onDone).toHaveBeenCalledOnce()
  })

  test("stays correct when the browser delays the interval", () => {
    setup()
    click("Pauza 1:30")
    // A background tab may run the interval only once a minute: the time
    // left comes from the end time, not from counting ticks.
    vi.setSystemTime(Date.now() + 60_000)
    advance(250)
    expect(clock()).toBe("0:30")
  })
})

describe("a rest kept over a reload", () => {
  function Kept({ onDone }) {
    return <RestTimer timer={useRestTimer({ onDone, storage: localStorage })} defaultSeconds={90} />
  }
  const open = () => {
    const onDone = vi.fn()
    return { onDone, ...render(<Kept onDone={onDone} />) }
  }
  const click = (name) => fireEvent.click(screen.getByRole("button", { name }))
  const advance = (ms) => act(() => vi.advanceTimersByTime(ms))
  const away = (ms) => vi.setSystemTime(Date.now() + ms)
  const startAndClose = () => {
    const { unmount } = open()
    click("Pauza 1:30")
    unmount()
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  test("goes on with the right time and rings at its end", () => {
    startAndClose()
    away(40_000)
    const { onDone } = open()
    expect(screen.getByRole("timer").textContent).toBe("0:50")
    advance(50_100)
    expect(onDone).toHaveBeenCalledOnce()
    expect(screen.getByRole("status").textContent).toContain("Pauza skončila")
  })

  test("+30 s is kept too", () => {
    const { unmount } = open()
    click("Pauza 1:30")
    click("Prodloužit pauzu o 30 sekund")
    unmount()
    open()
    expect(screen.getByRole("timer").textContent).toBe("2:00")
  })

  test("one that ended a moment ago rings, one from a few minutes ago is only shown, an old one is gone", () => {
    for (const [late, rings, shown] of [[60_000, 1, true], [5 * 60_000, 0, true], [11 * 60_000, 0, false]]) {
      startAndClose()
      away(90_000 + late)
      const { onDone, unmount } = open()
      advance(300)
      expect(onDone).toHaveBeenCalledTimes(rings)
      expect(screen.queryByText("Pauza skončila") !== null).toBe(shown)
      unmount()
      localStorage.clear()
    }
  })

  test("doesn't ring again after a reload, and OK forgets it", () => {
    const first = open()
    click("Pauza 1:30")
    advance(90_100)
    expect(first.onDone).toHaveBeenCalledOnce()
    first.unmount()

    const second = open()
    advance(1_000)
    expect(second.onDone).not.toHaveBeenCalled()
    click("OK")
    second.unmount()
    open()
    expect(screen.getByRole("button", { name: "Pauza 1:30" })).toBeTruthy()
  })

  test("a stopped one doesn't come back", () => {
    const { unmount } = open()
    click("Pauza 1:30")
    click("Zastavit pauzu")
    unmount()
    open()
    expect(screen.queryByRole("timer")).toBeNull()
  })

  test("the phone slept through the end with the app open", () => {
    const { onDone } = open()
    click("Pauza 1:30")
    away(90_000 + 5 * 60_000)
    advance(300)
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole("status").textContent).toContain("Pauza skončila")

    click("OK")
    click("Pauza 1:30")
    away(8 * 3600_000)
    advance(300)
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Pauza 1:30" })).toBeTruthy()
  })

  test("another tab's rest is shown here, and only one of them rings", () => {
    const { onDone } = open()
    const other = (rest) => {
      if (rest) localStorage.setItem(REST_KEY, JSON.stringify(rest))
      else localStorage.removeItem(REST_KEY)
      act(() => window.dispatchEvent(new StorageEvent("storage", { key: REST_KEY })))
    }
    const endsAt = Date.now() + 60_000
    other({ endsAt, rung: false })
    expect(screen.getByRole("timer").textContent).toBe("1:00")
    // It rang there; the event about it hasn't come yet.
    localStorage.setItem(REST_KEY, JSON.stringify({ endsAt, rung: true }))
    advance(60_100)
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole("status").textContent).toContain("Pauza skončila")
    other(null)
    expect(screen.queryByRole("status")).toBeNull()
  })

  test("a rest from another tab waits for that tab, then rings here if nobody did", () => {
    const { onDone } = open()
    const from = (seconds) => {
      localStorage.setItem(REST_KEY, JSON.stringify({ endsAt: Date.now() + seconds * 1000, rung: false }))
      act(() => window.dispatchEvent(new StorageEvent("storage", { key: REST_KEY })))
    }
    from(10)
    advance(10_300)
    expect(screen.getByRole("status").textContent).toContain("Pauza skončila")
    expect(onDone).not.toHaveBeenCalled()
    advance(1_500)
    expect(onDone).toHaveBeenCalledOnce()

    // Dismissed before the wait is over: quiet.
    from(10)
    advance(10_300)
    click("OK")
    advance(5_000)
    expect(onDone).toHaveBeenCalledOnce()
  })

  test("the tab that gets the lock rings, the others stay quiet", () => {
    const held = new Set()
    const request = vi.fn((name, _options, run) => {
      const free = !held.has(name)
      held.add(name)
      run(free ? { name } : null)
      return new Promise(() => {})
    })
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { locks: { request } }))
    try {
      const { onDone } = open()
      const other = vi.fn()
      render(<Kept onDone={other} />)
      fireEvent.click(screen.getAllByRole("button", { name: "Pauza 1:30" })[0])
      act(() => window.dispatchEvent(new StorageEvent("storage", { key: REST_KEY })))
      // Neither sees that the other has announced it.
      const setItem = Storage.prototype.setItem
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (key, value) {
        if (!value.includes('"rung":true')) setItem.call(this, key, value)
      })
      advance(95_000)
      expect(request).toHaveBeenCalledTimes(2)
      expect(onDone.mock.calls.length + other.mock.calls.length).toBe(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  test("damaged values and a blocked storage mean no rest", () => {
    for (const text of ["{", "null", "7", "{}", '{"endsAt":"soon"}', `{"endsAt":${Date.now() + 90 * 60_000}}`]) {
      localStorage.setItem(REST_KEY, text)
      expect(readRest(localStorage)).toBeNull()
    }
    const blocked = { getItem: () => { throw new Error("blocked") } }
    expect(readRest(blocked)).toBeNull()
    expect(readRest(null)).toBeNull()
  })
})

describe("RestTimer compact", () => {
  test("shows nothing while idle", () => {
    const timer = { running: false, finished: false, remaining: 0 }
    const { container } = render(<RestTimer timer={timer} defaultSeconds={90} compact />)
    expect(container.innerHTML).toBe("")
  })
})
