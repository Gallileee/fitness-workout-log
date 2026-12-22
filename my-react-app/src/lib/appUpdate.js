// src/lib/appUpdate.js
// Registers the service worker (public/sw.js) that opens the app with no connection, and
// says when a newer version of the app is saved and waiting. The page never reloads by
// itself, since that would lose whatever is being typed: the user picks the moment.
import { useCallback, useEffect, useRef, useState } from "react"

export const WORKER_URL = `${import.meta.env.BASE_URL}sw.js`
// The browser looks for a new version when the page loads. A phone keeps a tab open for
// days, so the app also asks when it comes back on screen, at most this often.
export const UPDATE_CHECK_MS = 60 * 60_000
// If the new version doesn't take over by then, reload anyway.
const TAKEOVER_MS = 4000

// Calls onReady() once a newer version waits. Returns { apply, stop }; apply() switches to
// it and reloads. Without service workers (plain http, some private windows) does nothing.
export function watchForUpdate({
  serviceWorker,
  onReady,
  doc = document,
  reload = () => window.location.reload(),
  now = Date.now,
}) {
  let registration = null
  let applying = false
  let reloaded = false
  let stopped = false
  let checkedAt = now()
  let controller = serviceWorker?.controller?.scriptURL

  const reloadOnce = () => {
    if (reloaded) return
    reloaded = true
    reload()
  }

  // Only a worker replacing this app's own one is an update; the first install isn't, nor
  // is taking over from rest-sw.js, the notification worker of earlier versions.
  const announce = (worker) => {
    if (!stopped && worker && worker.scriptURL === serviceWorker.controller?.scriptURL) onReady()
  }

  const onUpdateFound = () => {
    const worker = registration.installing
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed") announce(worker)
    })
  }

  // The new version took over: asked for here, or in another tab. The other tab's user
  // didn't ask for a reload of this one, so here it is only offered.
  const onControllerChange = () => {
    const previous = controller
    controller = serviceWorker.controller?.scriptURL
    if (applying) reloadOnce()
    else if (previous && previous === controller && !stopped) onReady()
  }

  const onVisible = () => {
    if (doc.visibilityState !== "visible" || !registration || now() - checkedAt < UPDATE_CHECK_MS) return
    checkedAt = now()
    // Offline or a server error: the next time will do.
    Promise.resolve(registration.update()).catch(() => {})
  }

  if (serviceWorker) {
    serviceWorker.addEventListener("controllerchange", onControllerChange)
    doc.addEventListener("visibilitychange", onVisible)
    Promise.resolve()
      .then(() => serviceWorker.register(WORKER_URL))
      .then((result) => {
        if (stopped) return
        registration = result
        registration.addEventListener("updatefound", onUpdateFound)
        if (registration.installing) onUpdateFound()
        announce(registration.waiting)
      })
      .catch((err) => console.warn("Aplikace se bez připojení neotevře:", err))
  }

  return {
    apply() {
      const waiting = registration?.waiting
      if (!waiting) return reloadOnce()
      applying = true
      waiting.postMessage({ type: "SKIP_WAITING" })
      setTimeout(reloadOnce, TAKEOVER_MS)
    },
    stop() {
      stopped = true
      serviceWorker?.removeEventListener("controllerchange", onControllerChange)
      doc.removeEventListener("visibilitychange", onVisible)
      registration?.removeEventListener("updatefound", onUpdateFound)
    },
  }
}

// { ready, apply }. Only in a build: the dev server's files change all the time.
export function useAppUpdate({ enabled = import.meta.env.PROD } = {}) {
  const [ready, setReady] = useState(false)
  const watcher = useRef(null)

  useEffect(() => {
    if (!enabled) return
    const current = watchForUpdate({ serviceWorker: navigator.serviceWorker, onReady: () => setReady(true) })
    watcher.current = current
    return () => current.stop()
  }, [enabled])

  const apply = useCallback(() => watcher.current?.apply(), [])
  return { ready, apply }
}
