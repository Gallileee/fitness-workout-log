# Plan: an unsaved new workout survives a reload or a closed tab

Date: 2026-12-13. Branch `feat/workout-draft`.

## Problem

A workout is logged during the session, one exercise after another, with the form open for an hour.
Phone browsers drop background tabs (a call, the camera, a music app), the app gets reloaded, or a tap
outside the dialog closes it. Today every one of these loses everything typed in: the form's state lives only
in React.

## Acceptance criteria

1. While a **new** workout is being filled in (not an edit), its date, type, exercises and note are kept in the
   browser (`localStorage`, key `fitness.workoutDraft.<userId>`) after every change, once it has at least one
   exercise or a note. Removing the last exercise and the note removes the draft.
2. Opening *Nový trénink* (or *Začít …* on the phone) while a draft exists opens the form with the draft's
   values and a status line: *Neuložený trénink z 13. 12. ve 14:05 je zpátky.* with *Zahodit* (confirming is not
   needed: it only empties the form, the user can see what they throw away).
3. *Zahodit* deletes the draft and the form starts again as today's workout (today's date, planned type).
4. Saving the workout deletes the draft. A failed save keeps it.
5. Closing the form (× , *Zrušit*, Escape, a tap outside) keeps the draft. Decision: a tap outside closes the
   dialog by accident too easily, and the restored form says how to throw it away.
6. Editing an existing workout never reads or writes the draft.
7. The draft is per user (another account in the same browser doesn't see it); a broken or foreign value in
   storage is ignored, and full or blocked storage never breaks the form.

## Smallest change

- `src/lib/workoutDraft.js`: `draftKey`, `sanitizeDraft`, `loadDraft`, `saveDraft`, `clearDraft`
  (same pattern as `lastImport.js`; exercises sanitized like the CSV import: name, whole sets/reps 1–100,
  weight 0–1000 kg).
- `WorkoutForm`: optional `onDraftChange(values)`, called when date/type/exercises/note differ from what was
  last reported (starting from the initial values, so mounting writes nothing); optional `restoredDraft`
  (`{ savedAt }`) and `onDiscardDraft` for the status line.
- `App`: loads the draft when opening a new workout, passes it as the initial values, clears it on a
  successful save and on *Zahodit* (which remounts the form via its `key`).

## Tests (first)

- lib: round trip, per-user key, sanitizing (bad JSON, wrong types, too many exercises, bad numbers),
  empty draft removes the key, storage that throws.
- WorkoutForm: no call on mount, a call after adding/removing an exercise and typing a note; the status line
  and *Zahodit*.
- App (demo client): add an exercise, unmount (= reload), render again, *Nový trénink* shows it with the status
  line; saving clears it; *Zahodit* restores today's form; editing a workout doesn't write a draft; a failed
  save keeps it.
