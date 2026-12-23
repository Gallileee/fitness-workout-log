import { describe, test, expect, vi } from "vitest"
import { readFileSync } from "node:fs"
import path from "node:path"
import { createInstallStore, installPlatform } from "./installApp"

const AGENTS = {
  safari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1",
  chromeIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1",
  inApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15",
  android: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
}

function fakeWindow({ userAgent = AGENTS.android, standalone = false, maxTouchPoints = 0, displayMode = "browser" } = {}) {
  const win = new EventTarget()
  win.navigator = { userAgent, standalone, maxTouchPoints }
  win.matchMedia = (query) => ({ matches: query === `(display-mode: ${displayMode})` })
  return win
}

const offerPrompt = (win, outcome = "accepted") => {
  const event = new Event("beforeinstallprompt", { cancelable: true })
  event.prompt = vi.fn(async () => {})
  event.userChoice = Promise.resolve({ outcome })
  win.dispatchEvent(event)
  return event
}

describe("installPlatform", () => {
  test.each([
    ["Safari on an iPhone", { userAgent: AGENTS.safari }, "ios"],
    ["Safari on an iPad, which says it is a Mac", { userAgent: AGENTS.mac, maxTouchPoints: 5 }, "ios"],
    ["Safari on a Mac", { userAgent: AGENTS.mac }, null],
    ["Chrome on an iPhone", { userAgent: AGENTS.chromeIos }, "ios-other"],
    ["a page opened inside an app", { userAgent: AGENTS.inApp }, "ios-other"],
    ["Chrome on Android", {}, null],
    ["the home screen of an iPhone", { userAgent: AGENTS.safari, standalone: true }, "installed"],
    ["an installed app elsewhere", { displayMode: "standalone" }, "installed"],
  ])("%s", (_name, options, expected) => {
    expect(installPlatform(fakeWindow(options))).toBe(expected)
  })
})

describe("the install prompt", () => {
  test("is held back until asked for, and used once", async () => {
    const win = fakeWindow()
    const store = createInstallStore(win)
    const listener = vi.fn()
    store.subscribe(listener)
    expect(await store.install()).toBe(false)

    const event = offerPrompt(win)
    expect(event.defaultPrevented).toBe(true)
    expect(store.way()).toBe("prompt")
    expect(listener).toHaveBeenCalledTimes(1)

    expect(await store.install()).toBe(true)
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(store.way()).toBeNull()
    expect(await store.install()).toBe(false)
  })

  test("a no is reported, and installing is noticed", async () => {
    const win = fakeWindow()
    const store = createInstallStore(win)
    offerPrompt(win, "dismissed")
    expect(await store.install()).toBe(false)
    offerPrompt(win)
    win.dispatchEvent(new Event("appinstalled"))
    expect(store.way()).toBe("installed")
  })
})

describe("the manifest", () => {
  const read = (file) => readFileSync(path.resolve(file))
  const manifest = JSON.parse(read("public/manifest.webmanifest"))
  const html = String(read("index.html"))
  // Width and height from the PNG header.
  const size = (file) => [16, 20].map((at) => read(`public/${file}`).readUInt32BE(at)).join("x")

  test("has the icons at the sizes it names", () => {
    expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]))
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true)
    for (const icon of manifest.icons) expect(size(icon.src)).toBe(icon.sizes)
    expect(size("apple-touch-icon.png")).toBe("180x180")
  })

  test("works under any base path", () => {
    for (const url of [manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src)]) {
      expect(new URL(url, "https://x.example/demo/manifest.webmanifest").href).toMatch(/^https:\/\/x\.example\/demo\//)
    }
    // An id is resolved against the origin, not the manifest, so it would be the same for every base.
    expect(manifest).not.toHaveProperty("id")
  })

  test("the page links it and has the same colour as the app", () => {
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"')
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"')
    expect(html).toContain(`name="theme-color" content="${manifest.theme_color}"`)
    expect(manifest.background_color).toBe(manifest.theme_color)
    expect(String(read("src/index.css"))).toContain(`background: ${manifest.theme_color};`)
  })
})
