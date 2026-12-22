# The app opens with no signal (2026-12-22)

Problem: a new workout saved with no connection is queued (42nd run), but only while the page is already
open. Opened or reloaded in a basement gym, the browser shows its own error page. And a queued workout the
server refuses stays in the list for good, blocking the ones queued after it.

## Acceptance criteria

Shell
- After one visit online, the production build opens with no network: the page, its script and its styles.
- The worker answers only for a fixed list of files made at build time (page, scripts, styles, icon, fonts).
  Supabase requests, other origins, other paths and anything but GET never reach its cache.
- A new deploy installs in the background and waits. The page offers *Načíst novou verzi*; nothing reloads
  by itself, and the offer isn't shown while the workout form is open. A half-finished install (one file
  missing, page and files from different deploys) is thrown away and the old version keeps working.
- Works under any Vite `base`, in the demo build, and beside another build on the same origin.
- One worker per scope: the rest-timer notification moves to it, and a browser that has the old `rest-sw.js`
  is switched over without a prompt. No worker support: the app behaves as before.

Session and data with no signal
- An expired Supabase token that can't be refreshed for lack of a connection doesn't sign the lifter out.
- Without a valid session nothing is loaded or sent with the anonymous key.
- The list says that saved workouts load once online, and they do load by themselves then.
- Signing out works with no connection (this device's session is removed).

Refused workouts
- A workout the server refused (400, 403, 409, 413, 422) is marked with the server's message, kept over a
  reload, retried with the rest of the queue, and can be thrown away after a confirmation in the card.
- It doesn't hold up the others. Other failures (401, 429, 5xx) aren't blamed on the workout.
- A full queue refuses the new workout (the form stays open) instead of dropping the oldest.

## Decisions

- Hand-written worker + a small Vite plugin for the file list, no Workbox: about 100 lines, one strategy.
- Cache first for the page: with a weak signal, network first would wait for a timeout at every start.
- History isn't cached: it would put one user's data in a store shared by everyone on the device.

## Tasks

1. `public/sw.js` + `appShellPlugin.js` (list, version) + tests that run the worker on fakes.
2. `lib/appUpdate.js` (register, update offer) + tests; `restNotification` uses the same worker.
3. `App`: session guard, offline messages, reload on reconnect, sign-out.
4. `pendingWorkouts`, `WorkoutList`: refusals and throwing one away.
5. Edge against `server.js` with a production build and a fake Supabase server; README, PROGRESS.
