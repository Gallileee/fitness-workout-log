# Save a new workout with no connection (2026-12-18)

Problem: the app is used in the gym, where the signal is often bad. Saving a new workout with no
connection showed an error and kept the dialog open; the lifter had to keep the phone on that screen
and try again later. The draft (41st run) kept the values, but the workout wasn't in the log, the
stats or the sets-per-muscle card until it was saved by hand.

## Acceptance criteria

- A new workout gets its id in the browser (`crypto.randomUUID()`), so sending it twice can't make
  two rows (`upsert` on `id` with `ignoreDuplicates`).
- When saving a new workout fails because there is no connection (`navigator.onLine === false`, or
  the request itself failed: *Failed to fetch*, *NetworkError*, *Load failed*, *fetch failed*), the
  workout goes to a queue in `localStorage` (`fitness.pendingWorkouts.<userId>`), the draft is
  cleared and the dialog closes as after a save. Other errors (a refused row, RLS) keep today's
  behaviour: the error in the dialog, the draft kept.
- Queued workouts show in the list (and so in the stats) with *Čeká na připojení* and no edit,
  delete or template buttons. A line above the list says how many wait, with *Odeslat teď*.
- The queue is sent when the browser says it is `online` again, after the workouts load, and on
  *Odeslat teď*; one send at a time. A sent workout loses its mark; one that fails stays queued, a
  refused one shows the server's message in the line.
- A broken or foreign value in storage is ignored; storage that throws never breaks saving.
- Edits of saved workouts are unchanged (an offline edit still shows the error): out of scope.

## Tasks

1. `src/lib/pendingWorkouts.js` + tests: `isNetworkError`, `loadPending`, `addPending`,
   `removePending` (sanitized with the draft's rules, at most 20).
2. Demo client: `insert` keeps an id the row brings, like PostgREST.
3. `App`: client id on insert, queue on a network error, merge the queue into the loaded list,
   `syncPending` (ref guard) on load, `online` and the button.
4. `WorkoutList`: the mark, no actions for a queued row, the line with the button.
5. App tests: offline save queues and closes; reload keeps it in the list; coming back online sends
   it once; a sent-twice workout stays one row; a refused send stays queued with the message.
