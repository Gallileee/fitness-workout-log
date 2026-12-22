import { describe, test, expect, vi, afterEach } from "vitest"
import { UPDATE_CHECK_MS, watchForUpdate } from "./appUpdate"

const APP = "https://fit.example/sw.js"

const worker = (state = "installed", scriptURL = APP) =>
  Object.assign(new EventTarget(), { state, scriptURL, postMessage: vi.fn() })

async function setup({ controller = worker("activated"), waiting = null, installing = null, register } = {}) {
  const registration = Object.assign(new EventTarget(), { waiting, installing, update: vi.fn(async () => {}) })
  const serviceWorker = Object.assign(new EventTarget(), {
    controller,
    register: register ?? vi.fn(async () => registration),
  })
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" })
  const clock = { now: 0 }
  const onReady = vi.fn()
  const reload = vi.fn()
  const watcher = watchForUpdate({ serviceWorker, onReady, doc, reload, now: () => clock.now })
  await new Promise((resolve) => setTimeout(resolve))
  const install = (next) => {
    registration.installing = next
    registration.dispatchEvent(new Event("updatefound"))
    next.state = "installed"
    registration.waiting = next
    next.dispatchEvent(new Event("statechange"))
  }
  const takeOver = (next) => {
    serviceWorker.controller = next
    serviceWorker.dispatchEvent(new Event("controllerchange"))
  }
  return { registration, serviceWorker, doc, clock, onReady, reload, watcher, install, takeOver }
}

describe("watchForUpdate", () => {
  afterEach(() => vi.useRealTimers())

  test("offers a version that is already waiting, or gets installed later", async () => {
    expect((await setup({ waiting: worker() })).onReady).toHaveBeenCalledTimes(1)

    const later = await setup()
    expect(later.onReady).not.toHaveBeenCalled()
    later.install(worker("installing"))
    expect(later.onReady).toHaveBeenCalledTimes(1)
    expect(later.reload).not.toHaveBeenCalled()
  })

  test("the first install and taking over from the old notification worker aren't updates", async () => {
    for (const controller of [null, worker("activated", "https://fit.example/rest-sw.js")]) {
      const s = await setup({ controller })
      const first = worker("installing")
      s.install(first)
      s.takeOver(first)
      expect(s.onReady).not.toHaveBeenCalled()
      expect(s.reload).not.toHaveBeenCalled()
    }
  })

  test("apply switches to the new version and reloads once", async () => {
    const waiting = worker()
    const s = await setup({ waiting })
    s.watcher.apply()
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" })
    expect(s.reload).not.toHaveBeenCalled()
    s.takeOver(waiting)
    s.takeOver(waiting)
    expect(s.reload).toHaveBeenCalledTimes(1)
  })

  test("apply reloads anyway when the new version doesn't take over", async () => {
    const s = await setup({ waiting: worker() })
    vi.useFakeTimers()
    s.watcher.apply()
    vi.advanceTimersByTime(5000)
    expect(s.reload).toHaveBeenCalledTimes(1)
  })

  test("a version applied in another tab is offered here, never reloaded", async () => {
    const s = await setup()
    s.takeOver(worker("activated"))
    expect(s.reload).not.toHaveBeenCalled()
    expect(s.onReady).toHaveBeenCalledTimes(1)
    s.watcher.apply() // nothing waits any more, so a plain reload is enough
    expect(s.reload).toHaveBeenCalledTimes(1)
  })

  test("asks for a new version when the app comes back, at most once an hour", async () => {
    const s = await setup()
    const show = () => s.doc.dispatchEvent(new Event("visibilitychange"))
    show()
    expect(s.registration.update).not.toHaveBeenCalled()
    s.clock.now = UPDATE_CHECK_MS
    show()
    show()
    expect(s.registration.update).toHaveBeenCalledTimes(1)
  })

  test("does nothing without service workers, and survives a failed registration", async () => {
    const onReady = vi.fn()
    watchForUpdate({ serviceWorker: undefined, onReady }).stop()
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const s = await setup({ register: vi.fn(async () => Promise.reject(new Error("insecure"))) })
    expect(s.onReady).not.toHaveBeenCalled()
    s.watcher.stop()
  })
})
