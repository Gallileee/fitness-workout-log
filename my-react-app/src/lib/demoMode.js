// src/lib/demoMode.js
// The app opened with ?demo in its address: sample data in memory and no account (src/demo/). It runs on
// the same address as the real app, so it must leave alone what that one keeps in the browser.

// A query rather than a path, so any static host serves it. The address never changes while the app runs.
export const DEMO_LINK = "?demo"
export const isDemo = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo")

// Who the demo's client says is signed in.
export const DEMO_USER = { userId: "demo-user", email: "demo@example.com" }

// The Storage interface, forgotten on reload.
export function createMemoryStorage() {
  const items = new Map()
  return {
    get length() {
      return items.size
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(String(key)) ?? null,
    setItem: (key, value) => void items.set(String(key), String(value)),
    removeItem: (key) => void items.delete(String(key)),
    clear: () => items.clear(),
  }
}

let storage
export const demoStorage = () => (storage ??= createMemoryStorage())
