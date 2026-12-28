// src/lib/restTimer.js
// Rest timer between sets / exercises. The timer stores when it ends rather
// than counting ticks, so it stays correct when the browser slows down
// intervals (background tabs, a locked phone screen).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"

export const DEFAULT_REST_SECONDS = 90

// Whole seconds left until `endsAt` (ms timestamp), rounded up, never negative:
// 89.2 s left shows as 1:30 until a full second has passed.
export function remainingSeconds(endsAt, now) {
  return Math.max(0, Math.ceil((endsAt - now) / 1000))
}

// 90 -> "1:30", 5 -> "0:05".
export function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

// The rest-timer preference ("off", "60", "90", ...) -> seconds, or null when off.
export function restSecondsFromPreference(value) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

// Vibrates (where supported) and plays a short beep. Never throws: browsers
// without these APIs, or that block audio until the user interacts, just stay quiet.
export function signalRestDone() {
  try {
    // Chrome refuses (and logs an error) before the user has interacted with the page.
    if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([200, 100, 200])
  } catch {
    // vibration not allowed
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.2, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.6)
    osc.onended = () => ctx.close()
  } catch {
    // audio not available
  }
}

const FOUR_TIMES_A_SECOND = (onChange) => {
  const id = setInterval(onChange, 250)
  return () => clearInterval(id)
}

// The seconds left until `endsAt`. Only the component that shows them calls this: the hook below lives
// in App, where a new number each second would render the whole app again.
export const useRemainingSeconds = (endsAt) =>
  useSyncExternalStore(FOUR_TIMES_A_SECOND, () => remainingSeconds(endsAt, Date.now()))

// { running, finished, endsAt, start(seconds), addTime(seconds), stop(), dismiss() }
// `finished` stays true after the countdown ends until dismissed or restarted.
export function useRestTimer({ onDone } = {}) {
  const [endsAt, setEndsAt] = useState(null)
  const [finished, setFinished] = useState(false)
  const onDoneRef = useRef(onDone)

  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    if (endsAt === null) return
    let done = false
    const check = () => {
      if (done) return
      if (remainingSeconds(endsAt, Date.now()) === 0) {
        done = true
        setEndsAt(null)
        setFinished(true)
        onDoneRef.current?.()
      }
    }
    const id = setInterval(check, 250)
    // A single timeout for the end itself: in a tab hidden for a few minutes Chrome can
    // run repeating timers only once a minute, while a one-off timer stays on time,
    // so the end (and its notification) isn't late.
    const end = setTimeout(check, Math.max(0, endsAt - Date.now()) + 10)
    return () => {
      clearInterval(id)
      clearTimeout(end)
    }
  }, [endsAt])

  const start = useCallback((seconds) => {
    setFinished(false)
    setEndsAt(Date.now() + seconds * 1000)
  }, [])

  const addTime = useCallback(
    (seconds) => {
      if (endsAt === null) return
      setEndsAt(endsAt + seconds * 1000)
    },
    [endsAt]
  )

  const stop = useCallback(() => {
    setEndsAt(null)
    setFinished(false)
  }, [])

  const dismiss = useCallback(() => setFinished(false), [])

  return { running: endsAt !== null, finished, endsAt, start, addTime, stop, dismiss }
}
