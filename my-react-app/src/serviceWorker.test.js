// The service worker (public/sw.js) and the plugin that fills in its file list
// (appShellPlugin.js), run on a fake cache and network.
import { describe, test, expect, vi } from "vitest"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describeBuild, fillWorker } from "../appShellPlugin.js"

const SOURCE = readFileSync(path.resolve("public/sw.js"), "utf8")
const ORIGIN = "https://fit.example"

// A deployed build; `tag` stands for the content hash in the file names.
function buildFiles(tag) {
  return {
    "index.html": `<script src="/assets/index-${tag}.js"></script><link href="/assets/index-${tag}.css">`,
    [`assets/index-${tag}.js`]: `app ${tag}`,
    [`assets/index-${tag}.css`]: `css ${tag}`,
    "assets/400-font.css": "font css",
    "assets/font.woff2": "font",
    "assets/font.woff": "old font",
    "icon.svg": "<svg/>",
  }
}

const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", woff2: "font/woff2", webmanifest: "application/manifest+json", png: "image/png" }

// One browser origin: its caches, and a server that can be redeployed or unreachable.
function createBrowser({ base = "/", files = buildFiles("v1") } = {}) {
  const stores = new Map()
  const browser = { files, offline: false, stores }
  const reply = (body, type) => {
    const res = new Response(body, { headers: { "content-type": type } })
    return res
  }
  browser.fetch = vi.fn(async (input) => {
    if (browser.offline) throw new TypeError("Failed to fetch")
    const url = new URL(typeof input === "string" ? input : input.url)
    const name = url.pathname.slice(base.length) || "index.html"
    // Like server.js: an unknown path gets the page with status 200.
    const known = name in browser.files ? name : "index.html"
    return reply(browser.files[known], TYPES[known.split(".").pop()] ?? "font/woff")
  })
  browser.caches = {
    keys: async () => [...stores.keys()],
    has: async (name) => stores.has(name),
    delete: async (name) => stores.delete(name),
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map())
      const store = stores.get(name)
      return {
        match: async (key) => store.get(key)?.clone(),
        put: async (key, response) => void store.set(key, response),
      }
    },
  }

  // Starts the worker of the build in `built` (deployed or not); raw: as the dev server has it.
  browser.worker = (built = browser.files, { raw = false } = {}) => {
    const listeners = {}
    const self = {
      registration: { scope: ORIGIN + base },
      addEventListener: (type, fn) => (listeners[type] = fn),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn(async () => {}) },
    }
    const code = raw ? SOURCE : fillWorker(SOURCE, describeBuild(built, SOURCE))
    new Function("self", "caches", "fetch", code)(self, browser.caches, browser.fetch)
    const run = (type, event = {}) => {
      let work
      listeners[type]({ ...event, waitUntil: (p) => (work = p) })
      return work
    }
    return {
      self,
      install: () => run("install"),
      activate: () => run("activate"),
      message: (data) => run("message", { data }),
      // The text of the worker's answer, or null when it leaves the request to the browser.
      request: async (url, { mode = "cors", method = "GET" } = {}) => {
        let answer = null
        listeners.fetch({
          request: { url: new URL(url, ORIGIN + base).href, mode, method },
          respondWith: (p) => (answer = p),
        })
        return answer && (await answer).text()
      },
    }
  }
  return browser
}

async function installed(browser, files) {
  const worker = browser.worker(files)
  await worker.install()
  await worker.activate()
  return worker
}

const page = { mode: "navigate" }

describe("the built file list", () => {
  test("splits files into the shell and fonts saved on use", () => {
    expect(describeBuild({ ...buildFiles("v1"), "sw.js": "x", "assets/index-v1.js.map": "{}" }, SOURCE)).toMatchObject({
      entry: ["assets/index-v1.css", "assets/index-v1.js"],
      shell: ["assets/400-font.css", "assets/index-v1.css", "assets/index-v1.js", "icon.svg"],
      lazy: ["assets/font.woff2"],
    })
  })

  test("the demo's data is saved only when someone opens the demo", () => {
    const demo = "assets/publicDemo-Ab_1.js"
    const build = describeBuild({ ...buildFiles("v1"), [demo]: "demo" }, SOURCE)
    expect(build.lazy).toContain(demo)
    expect(build.shell).not.toContain(demo)
  })

  test("the version changes with any file or the worker, and only then", () => {
    const version = (files, source = SOURCE) => describeBuild(files, source).version
    const files = buildFiles("v1")
    expect(version({ ...files })).toBe(version(files))
    expect(version({ ...files, "icon.svg": "<svg>new</svg>" })).not.toBe(version(files))
    expect(version(files, `${SOURCE}\n`)).not.toBe(version(files))
  })

  test("the build fails rather than shipping a worker without its list", () => {
    expect(() => fillWorker("nothing here", describeBuild(buildFiles("v1"), SOURCE))).toThrow(/BUILD/)
    expect(() => fillWorker(SOURCE, describeBuild({ "index.html": "" }, SOURCE))).toThrow(/index\.html/)
  })
})

describe("opening the app offline", () => {
  test("the manifest and the icons are part of the version", async () => {
    const files = { ...buildFiles("v1"), "manifest.webmanifest": "{}", "icon-192.png": "png" }
    const browser = createBrowser({ files })
    const worker = await installed(browser)
    browser.offline = true
    expect(await worker.request("/manifest.webmanifest")).toBe("{}")
    expect(await worker.request("/icon-192.png")).toBe("png")
    const changed = { ...files, "manifest.webmanifest": '{"name":"x"}' }
    expect(describeBuild(changed, SOURCE).version).not.toBe(describeBuild(files, SOURCE).version)
  })

  test.each(["/", "/fitness/"])("the page and its files come from the cache under %s", async (base) => {
    const browser = createBrowser({ base })
    const worker = await installed(browser)
    browser.offline = true
    for (const url of ["./", "./index.html", "./?code=abc"]) {
      expect(await worker.request(url, page)).toContain("index-v1.js")
    }
    expect(await worker.request("./assets/index-v1.js")).toBe("app v1")
    expect(await worker.request("./assets/index-v1.css")).toBe("css v1")
    expect(worker.self.clients.claim).toHaveBeenCalled()
  })

  test("a font is saved once it has been used", async () => {
    const browser = createBrowser()
    const worker = await installed(browser)
    browser.offline = true
    await expect(worker.request("/assets/font.woff2")).rejects.toThrow()
    browser.offline = false
    await worker.request("/assets/font.woff2")
    browser.offline = true
    expect(await worker.request("/assets/font.woff2")).toBe("font")
  })

  test("a font the server no longer has isn't saved as the page it answers with", async () => {
    const browser = createBrowser()
    const worker = await installed(browser)
    browser.files = buildFiles("v2")
    delete browser.files["assets/font.woff2"]
    await worker.request("/assets/font.woff2")
    browser.offline = true
    await expect(worker.request("/assets/font.woff2")).rejects.toThrow()
  })

  test("leaves everything else to the browser and saves nothing of it", async () => {
    const browser = createBrowser()
    const worker = await installed(browser)
    const [store] = browser.stores.values()
    const saved = [...store.keys()]
    for (const [url, options] of [
      ["https://project.supabase.co/rest/v1/workouts?select=*"],
      ["https://project.supabase.co/auth/v1/token?grant_type=refresh_token", { method: "POST" }],
      ["https://project.supabase.co/assets/index-v1.js"],
      ["/rest/v1/workouts"],
      ["/auth/v1/user"],
      ["/api/login"],
      ["/", { method: "POST", mode: "navigate" }],
      ["/icon.svg?x=1"],
      ["/another-app/", page],
    ]) {
      expect(await worker.request(url, options), url).toBeNull()
    }
    expect([...store.keys()]).toEqual(saved)
    expect(saved.every((url) => url.startsWith(`${ORIGIN}/`))).toBe(true)
  })

  test("a cache the browser has emptied falls back to the network", async () => {
    const browser = createBrowser()
    const worker = await installed(browser)
    browser.stores.clear()
    browser.fetch.mockClear()
    expect(await worker.request("/", page)).toContain("index-v1.js")
    expect(browser.fetch).toHaveBeenCalledTimes(1)
  })
})

describe("a new version", () => {
  test("waits, with the old one still working offline, until asked", async () => {
    const browser = createBrowser()
    const old = await installed(browser)
    expect(old.self.skipWaiting).toHaveBeenCalled()

    browser.files = buildFiles("v2")
    const next = browser.worker()
    await next.install()
    expect(next.self.skipWaiting).not.toHaveBeenCalled()
    browser.offline = true
    expect(await old.request("/", page)).toContain("index-v1.js")
    expect(await old.request("/assets/index-v1.js")).toBe("app v1")

    next.message({ type: "something else" })
    expect(next.self.skipWaiting).not.toHaveBeenCalled()
    next.message({ type: "SKIP_WAITING" })
    expect(next.self.skipWaiting).toHaveBeenCalled()
    await next.activate()
    expect(browser.stores.size).toBe(1)
    expect(await next.request("/", page)).toContain("index-v2.js")
  })

  test.each([
    ["a file is missing", () => ({ ...buildFiles("v2"), "assets/index-v2.js": undefined })],
    ["the page is still the old one", () => ({ ...buildFiles("v2"), "index.html": buildFiles("v1")["index.html"] })],
  ])("isn't installed when %s", async (_name, deployed) => {
    const browser = createBrowser()
    const old = await installed(browser)
    browser.files = Object.fromEntries(Object.entries(deployed()).filter(([, body]) => body !== undefined))
    await expect(browser.worker(buildFiles("v2")).install()).rejects.toThrow()
    expect(browser.stores.size).toBe(1)
    browser.offline = true
    expect(await old.request("/assets/index-v1.js")).toBe("app v1")
  })

  test("a failed reinstall of the running version keeps its cache", async () => {
    const browser = createBrowser()
    const worker = await installed(browser)
    browser.offline = true
    await expect(browser.worker().install()).rejects.toThrow()
    expect(await worker.request("/", page)).toContain("index-v1.js")
  })

  test("leaves the caches of another build on the same origin alone", async () => {
    const browser = createBrowser()
    browser.stores.set("fitness-shell:/demo/:abc", new Map())
    browser.stores.set("something-else", new Map())
    const worker = await installed(browser)
    expect(worker.self.skipWaiting).toHaveBeenCalled() // /demo/ isn't an older version of this one
    expect([...browser.stores.keys()]).toEqual(expect.arrayContaining(["fitness-shell:/demo/:abc", "something-else"]))
  })

  test("the worker without a list (dev server) takes over, removes the caches and answers nothing", async () => {
    const browser = createBrowser()
    await installed(browser)
    const worker = browser.worker(undefined, { raw: true })
    await worker.install()
    expect(worker.self.skipWaiting).toHaveBeenCalled()
    await worker.activate()
    expect(browser.stores.size).toBe(0)
    expect(await worker.request("/", page)).toBeNull()
  })
})
