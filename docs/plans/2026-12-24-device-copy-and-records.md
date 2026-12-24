# History with no signal, and records where they happen (2026-12-24)

Problem 1: the app opens offline, but without the history: no *Minule*, no suggestion, the default plan instead of
the lifter's own, no templates. A basement gym is exactly where last time's numbers are needed.
Problem 2: a new record is only visible to someone who compares the table under *Osobní rekordy* by hand.

## Copy on the device: acceptance criteria

- After a load, the workouts, weekly plan, plan history and templates are kept in `localStorage`, per user. Saves,
  deletions and imports update the copy.
- The next opening shows the copy at once and replaces it when the account answers. With no connection it stays:
  *Minule*, *Návrh*, today's exercises, templates, records and the plan work, and the list says from when the copy is.
- A saved workout from the copy can be edited and deleted offline. If the account has a newer version, the existing
  conflict choice decides; nothing is overwritten.
- The plan stays read-only until the account's plan is loaded.
- Without a copy, everything is as before. A broken value or a full or blocked storage never breaks the app.
- The copy takes at most 1.5 million characters (thousands of workouts); beyond that the oldest are left out and the
  list and the CSV export say so. It must not crowd out the queue of unsent workouts.

Shared devices (the open question in PROGRESS): signing out, or a session that has ended, removes every copy on the
device. Unlike the queue and the draft it is only a copy, so nothing is lost.

## Records: acceptance criteria

- The workout that holds an exercise's heaviest weight or best estimated 1RM is marked, in the history, in *Dnes* and
  in the open form. The mark is only where the record stands now, so each exercise has at most one per kind.
- An exercise logged for the first time (no earlier weight to beat) and bodyweight entries have no mark.
- A record tied later stays with the earlier day, also in the records table's dates.
- The form shows the record to beat under *Minule*, and says when the typed numbers would beat it.

No migration, no new dependency.
