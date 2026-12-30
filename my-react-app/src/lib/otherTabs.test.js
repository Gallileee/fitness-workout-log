import { locks } from "node:worker_threads"
import { expect, test, vi } from "vitest"
import { inOneTab } from "./otherTabs"

// The Web Locks of Node, where it has them, are the same thing as in a browser.
const real = test.skipIf(!locks)

real("the second one starts when the first is done, also when that failed", async () => {
  const steps = []
  let fail
  const first = inOneTab("a", () => new Promise((_, reject) => (steps.push("first"), (fail = reject))), { locks })
  await vi.waitFor(() => expect(steps).toEqual(["first"]))
  const second = inOneTab("a", async () => steps.push("second"), { locks })
  await inOneTab("b", async () => steps.push("another name"), { locks })
  expect(steps).toEqual(["first", "another name"])
  fail(new Error("no connection"))
  await expect(first).rejects.toThrow("no connection")
  expect(await second).toBe(3)
})

real("waits a moment for the storage of the tab before", async () => {
  const start = performance.now()
  await inOneTab("c", async () => {}, { locks, settle: 60 })
  expect(performance.now() - start).toBeGreaterThanOrEqual(55)
})

real("doesn't wait forever for a tab that sleeps", async () => {
  let wakeUp
  const asleep = inOneTab("a", () => new Promise((resolve) => (wakeUp = resolve)), { locks, settle: 0 })
  await vi.waitFor(() => expect(wakeUp).toBeDefined())
  expect(await inOneTab("a", async () => "went ahead", { locks, patience: 20 })).toBe("went ahead")
  wakeUp()
  await asleep
})

test("works where there are no locks, and lets an error through", async () => {
  expect(await inOneTab("a", async () => 1, { locks: undefined })).toBe(1)
  await expect(inOneTab("a", async () => { throw new Error("no") }, { locks: undefined })).rejects.toThrow("no")
})
