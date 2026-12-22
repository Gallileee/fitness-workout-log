// public/sw.js
// The app's only service worker (a scope can have just one):
// - opens the app with no connection, from files saved at install time;
// - shows the rest-timer notification (src/lib/restNotification.js), which
//   Android Chrome allows only through a service worker.
//
// It answers only for the files listed in BUILD. Everything else (Supabase, other
// origins, other paths) goes to the network untouched and is never stored.
//
// appShellPlugin.js fills BUILD in during `vite build`. As it stands here (the dev
// server) the list is empty, so nothing is cached and older caches are removed.
const BUILD = { version: "dev", entry: [], shell: [], lazy: [] }

// Caches belong to the whole origin: the scope in the name keeps two builds under
// different base paths from deleting each other's.
const PREFIX = `fitness-shell:${new URL(self.registration.scope).pathname}:`
const CACHE = PREFIX + BUILD.version

const absolute = (file) => new URL(file, self.registration.scope).href
const PAGE = absolute("./")
const SHELL = new Set(BUILD.shell.map(absolute))
const LAZY = new Set(BUILD.lazy.map(absolute))

const isHtml = (response) => (response.headers.get("content-type") ?? "").includes("text/html")

// The server answers unknown paths with index.html, so a missing script would be a 200 too.
async function download(url) {
  const response = await fetch(url, { cache: "no-cache" })
  if (!response.ok || response.redirected || isHtml(response) !== (url === PAGE)) {
    throw new Error(`Cannot save ${url} for offline use (${response.status})`)
  }
  return response
}

// All files or nothing. In the middle of a deploy the page can still be the old one:
// it must name this build's files, or it would later ask for files that aren't there.
async function saveShell() {
  const existed = await caches.has(CACHE)
  try {
    const page = await download(PAGE)
    const html = await page.clone().text()
    if (!BUILD.entry.every((file) => html.includes(file))) throw new Error("The page is from another build")
    const files = await Promise.all([...SHELL].map(async (url) => [url, await download(url)]))
    const cache = await caches.open(CACHE)
    await Promise.all([[PAGE, page], ...files].map(([url, response]) => cache.put(url, response)))
  } catch (err) {
    if (!existed) await caches.delete(CACHE)
    throw err
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const updating = (await caches.keys()).some((name) => name.startsWith(PREFIX))
      if (BUILD.shell.length) await saveShell()
      // An update waits until the user asks for it (the message below) or closes the app.
      // The first install, also over the old rest-sw.js, has no old version to protect.
      if (!updating || !BUILD.shell.length) self.skipWaiting()
    })(),
  )
})

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      await Promise.all(old.map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

async function fromCache(key, request, { save = false } = {}) {
  let cache = null
  try {
    cache = await caches.open(CACHE)
    const saved = await cache.match(key, { ignoreVary: true })
    if (saved) return saved
  } catch {
    // A broken cache must not break the app while there is a network.
  }
  const response = await fetch(request)
  if (save && cache && response.ok && !isHtml(response)) await cache.put(key, response.clone()).catch(() => {})
  return response
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (!BUILD.shell.length || request.method !== "GET") return
  const url = new URL(request.url)

  if (request.mode === "navigate") {
    // Only the app's own address, whatever its query (sign-in links have one).
    const address = url.origin + url.pathname
    if (address === PAGE || address === `${PAGE}index.html`) event.respondWith(fromCache(PAGE, request))
  } else if (SHELL.has(url.href)) {
    event.respondWith(fromCache(url.href, request))
  } else if (LAZY.has(url.href)) {
    // Heading fonts: saved once they are used, not all of them up front.
    event.respondWith(fromCache(url.href, request, { save: true }))
  }
})

// A tap on "Pauza skončila" brings the app back (or opens it if it was closed).
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.registration.scope))
      return open ? open.focus() : self.clients.openWindow(self.registration.scope)
    }),
  )
})
