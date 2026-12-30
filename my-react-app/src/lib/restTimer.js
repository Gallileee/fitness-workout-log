// src/lib/restTimer.js
// Rest timer between sets / exercises. The timer stores when it ends rather
// than counting ticks, so it stays correct when the browser slows down
// intervals (background tabs, a locked phone screen). That time is kept in the
// browser too, so a reload or a closed app doesn't lose the rest.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"

export const DEFAULT_REST_SECONDS = 90

export const REST_KEY = "fitness.restTimer"
// A rest that ended longer ago than this (the phone slept, the app was closed) doesn't ring any more.
export const RING_WITHIN_MS = 2 * 60_000
// "Pauza skončila" is still worth saying this long after the end when the app comes back.
export const SHOW_WITHIN_MS = 10 * 60_000
// The tab that started the rest rings at its end; the others give it this long before one of them does.
const OTHERS_WAIT_MS = 1_500
// Nobody rests longer; the clock was changed or the value is damaged.
const MAX_AHEAD_MS = 60 * 60_000

// The rest kept in the browser: { endsAt, rung } or null. rung: some tab has already announced its end.
export function readRest(storage, now = Date.now()) {
  try {
    const { endsAt, rung } = JSON.parse(storage?.getItem(REST_KEY) ?? "null") ?? {}
    if (!Number.isFinite(endsAt) || endsAt - now > MAX_AHEAD_MS || now - endsAt > SHOW_WITHIN_MS) return null
    return { endsAt, rung: rung === true }
  } catch {
    return null
  }
}

// rest: { endsAt, rung }, or null to forget it. Without a storage the rest lives only in the open app.
function keepRest(storage, rest) {
  try {
    if (rest) storage?.setItem(REST_KEY, JSON.stringify(rest))
    else storage?.removeItem(REST_KEY)
  } catch {
    // Full or blocked.
  }
}

// Whether this tab started (or moved) the rest, also after its reload. The tab the lifter used is the
// one that may make a sound: browsers keep an untouched one quiet.
function markOwn(endsAt) {
  try {
    globalThis.sessionStorage?.setItem(REST_KEY, String(endsAt))
  } catch {
    // Blocked: it waits like the others.
  }
}
function isOwn(endsAt) {
  try {
    return globalThis.sessionStorage?.getItem(REST_KEY) === String(endsAt)
  } catch {
    return false
  }
}

// Calls `ring` in only one of the tabs that ask about the same rest. Tabs see each other's localStorage
// with a delay, so it can't decide this; a lock can. It is held until the others wouldn't ring any more.
function ringOnce(endsAt, ring, locks = globalThis.navigator?.locks) {
  if (!locks) return ring()
  let asked = false
  locks
    .request(`${REST_KEY}.${endsAt}`, { ifAvailable: true }, (lock) => {
      asked = true
      if (!lock) return
      ring()
      return new Promise((resolve) => setTimeout(resolve, RING_WITHIN_MS))
    })
    .catch(() => asked || ring())
}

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

// A place for a sound, or null. One opened by a tap may be heard later too.
export function openSound() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    return AudioContext ? new AudioContext() : null
  } catch {
    return null
  }
}

// Vibrates (where supported) and plays a short beep. Never throws: browsers
// without these APIs, or that block audio until the user interacts, just stay quiet.
// last: the sound is closed after it.
export function signal(sound, { last = false } = {}) {
  try {
    // Chrome refuses (and logs an error) before the user has interacted with the page.
    if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([200, 100, 200])
  } catch {
    // vibration not allowed
  }
  try {
    if (!sound) return
    const osc = sound.createOscillator()
    const gain = sound.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.2, sound.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, sound.currentTime + 0.6)
    osc.connect(gain).connect(sound.destination)
    osc.start()
    osc.stop(sound.currentTime + 0.6)
    if (last) osc.onended = () => sound.close()
  } catch {
    // audio not available
  }
}

// The sound of the rest: opened by the tap that starts one, and then the same for every rest.
let restSound = null
function openRestSound() {
  if (!restSound || restSound.state === "closed") restSound = openSound()
  restSound?.resume?.()?.catch?.(() => {}) // a phone puts it to sleep with the app
}

export function signalRestDone() {
  openRestSound() // after a reload there was no tap
  signal(restSound)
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
// onDone: called at the end, once in all the tabs, and not when the end is noticed too late.
// storage: where the rest is kept (localStorage); its other tabs show the same one.
export function useRestTimer({ onDone, storage = null } = {}) {
  // { endsAt, rung } or null; `rung` here means that it's over.
  const [rest, setRest] = useState(() => readRest(storage))
  const endsAt = rest?.rung === false ? rest.endsAt : null
  const onDoneRef = useRef(onDone)
  const waiting = useRef(null)

  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => () => clearTimeout(waiting.current), [])

  const change = useCallback(
    (next) => {
      keepRest(storage, next)
      setRest(next)
    },
    [storage],
  )

  useEffect(() => {
    if (endsAt === null) return
    let done = false
    const check = () => {
      const late = Date.now() - endsAt
      if (done || late < 0) return
      done = true
      const kept = readRest(storage)
      const over = { endsAt, rung: true }
      const ring = () => ringOnce(endsAt, () => onDoneRef.current?.())
      if (late > SHOW_WITHIN_MS) change(null)
      else if (late > RING_WITHIN_MS || (kept?.endsAt === endsAt && kept.rung)) change(over)
      else if (!storage || isOwn(endsAt)) {
        change(over)
        ring()
      } else {
        setRest(over)
        waiting.current = setTimeout(() => {
          // Announced or dismissed meanwhile, here or in another tab.
          const now = readRest(storage)
          if (now?.endsAt !== endsAt || now.rung) return
          keepRest(storage, over)
          ring()
        }, OTHERS_WAIT_MS)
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
  }, [endsAt, storage, change])

  // Another tab started, moved, stopped or ended it.
  useEffect(() => {
    if (!storage) return
    const onStorage = (e) => {
      if (e.key === REST_KEY || e.key === null) setRest(readRest(storage))
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [storage])

  const begin = useCallback(
    (end) => {
      openRestSound()
      markOwn(end)
      change({ endsAt: end, rung: false })
    },
    [change],
  )
  const start = useCallback((seconds) => begin(Date.now() + seconds * 1000), [begin])

  const addTime = useCallback(
    (seconds) => {
      if (endsAt !== null) begin(endsAt + seconds * 1000)
    },
    [endsAt, begin],
  )

  const stop = useCallback(() => change(null), [change])

  return { running: endsAt !== null, finished: rest?.rung === true, endsAt, start, addTime, stop, dismiss: stop }
}
