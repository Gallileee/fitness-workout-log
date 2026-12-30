import { afterEach, beforeEach, expect, test } from "vitest"
import { createMemoryStorage, isDemo } from "./demoMode"
import { browserStorage } from "./preferences"

beforeEach(() => localStorage.setItem("user", "mine"))
afterEach(() => window.history.replaceState(null, "", "/"))

test("the demo is on only with ?demo in the address", () => {
  for (const [address, on] of [["/", false], ["/?demo", true], ["/?utm=x&demo=1", true], ["/?demolition", false], ["/demo", false], ["/#demo", false]]) {
    window.history.replaceState(null, "", address)
    expect([address, isDemo()]).toEqual([address, on])
  }
})

test("in the demo the app gets a storage of its own, the same one each time", () => {
  expect(browserStorage()).toBe(localStorage)
  window.history.replaceState(null, "", "/?demo")
  const storage = browserStorage()
  expect(storage.getItem("user")).toBeNull()
  storage.setItem("user", "demo")
  expect(browserStorage().getItem("user")).toBe("demo")
  expect(localStorage.getItem("user")).toBe("mine")
})

test("the storage in memory works like the browser's", () => {
  const storage = createMemoryStorage()
  storage.setItem("a", 1)
  storage.setItem("b", null)
  expect([storage.length, storage.key(0), storage.key(5), storage.getItem("a"), storage.getItem("b"), storage.getItem("c")]).toEqual([2, "a", null, "1", "null", null])
  storage.removeItem("a")
  storage.removeItem("missing")
  expect([storage.length, storage.getItem("a")]).toEqual([1, null])
  storage.clear()
  expect(storage.length).toBe(0)
})
