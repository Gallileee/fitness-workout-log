# Install the app, edit and delete with no signal, all muscles' trend (2026-12-22)

Follows `2026-12-22-offline-app.md`. Three changes, in this order; each is finished before the next starts.

## 1. Installable app

- A web app manifest with 192, 512 and maskable icons, an Apple touch icon and the app's own colours (`#09090b`).
  Addresses in it are relative, so it works under any Vite `base`. The favicon stops being Vite's logo.
- The manifest and the icons are in the service worker's file list, so a change to them is a new version.
- An offer on the overview: a button where the browser has an install prompt, steps for Safari on iPhone and iPad.
  Shown once there are three saved workouts and nothing else needs attention (a workout in progress, a new version,
  a queue, a failed load). *Ne, díky*, also in the browser's own prompt, hides it for good; Settings keeps the way in.
- An update from the version on `main` and back again works, with the app opening offline after each.

## 2. Editing and deleting with no signal

- A change to a saved workout made with no connection is kept in the browser and sent later, after new workouts.
- It is written only over the version the lifter saw. The table has no version column and gets none (no
  migration): the update and the delete name the seen date, type, note and exercises in their conditions,
  so the database compares and writes in one step.
- Changed or deleted elsewhere: nothing is written; the card shows both versions and the lifter picks.
- Several edits of a workout are one change against the first version. A lost answer isn't a conflict: versions
  that may have reached the server are remembered.
- A queued new workout can be edited and deleted, also while it is being sent.
- Refused changes say why and can be thrown away. The queue is per user, survives signing out, and is never sent
  under another account. Two tabs see one queue; neither overwrites the other's edit silently.
- Saving online goes the same way, so a page left open for days can't overwrite a newer version either.

Decisions: changes have their own storage key. The version on `main` reads the old key as *new* workouts: it would
"send" an edit, get no error and drop it. After a rollback it leaves the new key alone.

## 3. All muscles' trend

- Ten muscles by eight weeks next to the single-muscle trend, the same counting, readable at 375 px without
  scrolling sideways, and a real table for a screen reader.

## Checks

Unit and component tests, mutation of the queue, Edge with production builds against `server.js` and a fake Supabase
server, screenshots at 375 and 1440 px.
