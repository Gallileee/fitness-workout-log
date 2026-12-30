// Runs before every test file (vite.config.js → test.setupFiles).
import { afterEach } from "vitest"
import { cleanup } from "@testing-library/react"

// jsdom has no layout engine, so it lacks these browser APIs. Minimal stand-ins:
// no media query matches (the app picks the desktop layout) and sizes never change.
window.matchMedia ??= (query) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
})

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom asks for English; the tests read the Czech texts.
Object.defineProperty(navigator, "languages", { configurable: true, get: () => ["cs-CZ"] })

// Unmount rendered components and clear storage, so tests can't affect each other.
afterEach(() => {
  cleanup()
  localStorage.clear()
})

// jsdom has no modal dialogs. Escape, the focus and the backdrop are the browser's work and aren't imitated.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function () {
  if (!this.open) return
  this.open = false
  this.dispatchEvent(new Event("close"))
}
