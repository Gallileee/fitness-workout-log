// src/lib/useOnline.js
import { useSyncExternalStore } from "react"

function subscribe(onChange) {
  window.addEventListener("online", onChange)
  window.addEventListener("offline", onChange)
  return () => {
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
  }
}

// False when the browser knows there is no connection. True only means there may be one.
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine !== false)
