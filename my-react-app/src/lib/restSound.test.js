import { afterEach, expect, test, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { signalRestDone, useRestTimer } from "./restTimer.js"

afterEach(() => vi.unstubAllGlobals())

test("one sound, opened when the rest starts and played at its end", () => {
  const opened = []
  class Sound {
    constructor() {
      opened.push(this)
      this.beeps = 0
      this.resume = vi.fn(() => Promise.reject(new Error("not allowed")))
    }
    createOscillator() {
      return { frequency: {}, connect: (gain) => gain, start: () => this.beeps++, stop: () => {} }
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => {} }
    }
  }
  vi.stubGlobal("AudioContext", Sound)
  const { result } = renderHook(() => useRestTimer())
  act(() => result.current.start(60))
  expect(opened).toHaveLength(1)
  expect(opened[0].beeps).toBe(0)
  signalRestDone()
  act(() => result.current.start(60))
  signalRestDone()
  expect(opened).toHaveLength(1)
  expect(opened[0].beeps).toBe(2)
  expect(opened[0].resume).toHaveBeenCalled()
})
