// src/lib/otherTabs.js
// One tab at a time for work on what all tabs of the browser share (Web Locks).

// A tab the system has put to sleep (Safari on a phone) keeps its lock, so nobody waits for one forever.
const PATIENCE_MS = 20_000

// Runs work() once no other tab is in the middle of work with the same name, and returns what it returns.
export async function inOneTab(name, work, { locks = globalThis.navigator?.locks, patience = PATIENCE_MS } = {}) {
  if (!locks) return work() // plain http, old browsers
  const waiting = new AbortController()
  const timer = setTimeout(() => waiting.abort(), patience)
  let started = false
  try {
    return await locks.request(name, { signal: waiting.signal }, () => {
      started = true
      clearTimeout(timer)
      return work()
    })
  } catch (err) {
    if (started) throw err
    return work()
  } finally {
    clearTimeout(timer)
  }
}
