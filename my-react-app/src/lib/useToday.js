// src/lib/useToday.js
import { useSyncExternalStore } from "react"
import { toIsoDate } from "./adherence.js"

const LOOK_EVERY_MS = 30_000

function subscribe(onChange) {
  const id = setInterval(onChange, LOOK_EVERY_MS)
  document.addEventListener("visibilitychange", onChange) // a phone waking up the next morning
  return () => {
    clearInterval(id)
    document.removeEventListener("visibilitychange", onChange)
  }
}

// Today as "2026-12-28". Renders again only when the day changes, also while nobody touches the app.
export const useToday = () => useSyncExternalStore(subscribe, () => toIsoDate(new Date()))
