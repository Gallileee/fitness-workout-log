// src/lib/installApp.js
// Installing the app on the home screen (public/manifest.webmanifest). Chrome, Edge and others
// hand the page an event with their install prompt; Safari has none, only its share menu.
import { useCallback, useState, useSyncExternalStore } from "react"
import { browserStorage } from "./preferences.js"

export const DISMISSED_KEY = "fitness.installOffer"
// The offer waits until the app has proved useful: this many saved workouts.
export const OFFER_AFTER_WORKOUTS = 3

// "installed": running from the home screen. "ios": Safari on an iPhone or iPad. "ios-other": another
// browser there (or a page opened inside an app). null: anything else.
export function installPlatform(win = window) {
  const nav = win.navigator
  if (nav.standalone === true || win.matchMedia?.("(display-mode: standalone)")?.matches) return "installed"
  const agent = nav.userAgent ?? ""
  // An iPad says it is a Mac, but a Mac has no touch screen.
  const apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && nav.maxTouchPoints > 1)
  if (!apple) return null
  // Only Safari itself has both words; Chrome, Firefox and pages inside apps lack "Version/".
  return /Version\/.*Safari\//.test(agent) ? "ios" : "ios-other"
}

// Keeps the browser's install event until the lifter asks for it. It comes once, possibly before
// React renders, so the store listens from the moment this file is loaded.
export function createInstallStore(win) {
  let event = null
  let installed = false
  const listeners = new Set()
  const changed = () => listeners.forEach((listener) => listener())

  win.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault() // no banner from the browser itself, e.g. in the middle of a workout
    event = e
    changed()
  })
  win.addEventListener("appinstalled", () => {
    event = null
    installed = true
    changed()
  })

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    // "prompt" (install() works), or one of installPlatform's answers.
    way: () => (installed ? "installed" : event ? "prompt" : installPlatform(win)),
    // Opens the browser's prompt; true when the lifter agreed. An event can be used only once.
    async install() {
      const current = event
      if (!current) return false
      event = null
      changed()
      await current.prompt()
      return (await current.userChoice)?.outcome === "accepted"
    },
  }
}

const browserStore = createInstallStore(window)

function readDismissed() {
  try {
    return browserStorage().getItem(DISMISSED_KEY) === "dismissed"
  } catch {
    return false
  }
}

// { way, dismissed, install, dismiss }. Saying no in the browser's prompt counts as dismissing too.
export function useInstall(store = browserStore) {
  const way = useSyncExternalStore(store.subscribe, store.way)
  const [dismissed, setDismissed] = useState(readDismissed)

  const dismiss = useCallback(() => {
    setDismissed(true)
    try {
      browserStorage().setItem(DISMISSED_KEY, "dismissed")
    } catch {
      // Blocked storage: hidden until the next load.
    }
  }, [])

  const install = useCallback(async () => {
    try {
      if (!(await store.install())) dismiss()
    } catch (err) {
      console.warn("Instalace se nespustila:", err)
    }
  }, [store, dismiss])

  return { way, dismissed, install, dismiss }
}
