# Hand-assigned muscles in the account Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the muscles assigned by hand (`preferences.exerciseMuscles`, 37th run) in the user's Supabase
account, so they follow the user to another device, the way workout templates and the plan history do.

**Architecture:** A new table `exercise_muscles` (one row per user and exercise name) with RLS, and a small store
module `src/lib/exerciseMusclesStore.js` that takes the client as a parameter (like `templates.js` and
`weeklyPlanStore.js`), so it is tested with a fake. `preferences.exerciseMuscles` stays as the browser's copy:
the card keeps reading it, and it is the fallback when the table is missing. After sign-in the app loads the
account's map and puts it into the preferences; every assignment is also saved to the account.

**Tech Stack:** React 19, Supabase JS, Vitest + Testing Library. No new dependencies.

**Spec:** PROGRESS.md next step 3 ("keeping hand-assigned muscles in the account instead of the browser").

## Design

- Table `exercise_muscles(id, user_id → auth.users on delete cascade, exercise_name, muscle, updated_at,
  unique (user_id, exercise_name))`. `exercise_name` is the app's key (`exerciseKey`: trimmed, lower case,
  1–100 characters); `muscle` is one of the ten muscle ids or `none` (a check constraint, kept equal to
  `MUSCLE_CHOICES` by a test that reads the migration). RLS: select, insert, update, delete own rows.
- Saving a choice upserts on `user_id,exercise_name`; *Zrušit* (choice "") deletes the row. Saves run one after
  another in the order they were made, so a quick assign-then-undo can't reach the database reversed.
- **Upload once.** The first successful load on a device (no `fitness.exerciseMusclesInAccount` key in
  localStorage) uploads the browser's choices that the account doesn't have (an upsert with
  `ignoreDuplicates`, so the account wins on conflict), then sets the key. From then on the account is the source:
  its map replaces the browser's copy after each sign-in. The key is per device, not per user, so a second user
  signing in on the same browser never gets the first user's choices uploaded into their account.
- Choices made while the account is still loading are applied on top of the loaded map (and saved), not lost.
- **Table missing / load error:** a `console.warn`, nothing else; the browser's choices keep working as before,
  and the upload waits for the next sign-in that can load the table. Saves that fail are also only warned about
  (the choice stays on screen and in the browser).
- Sign-out clears the browser's copy once it mirrors an account, so the next person on the device doesn't see it.
- Demo client: an `exercise_muscles` table (empty) and array upserts with `ignoreDuplicates`, like PostgREST.

## Acceptance criteria

1. A choice in the *Partie* card is saved to `exercise_muscles`; *Zrušit* deletes the row.
2. Signing in loads the account's choices into the card (a choice made on another device counts here).
3. On the first sign-in on a device, the browser's earlier choices are uploaded; a name the account already has
   keeps the account's muscle. Later sign-ins upload nothing.
4. Without the table the app loads, the card works from the browser's choices, and a warning is logged; no crash.
5. Sign-out after a sync clears the browser's copy.

## Review Focus

- Second user on the same browser: no upload of someone else's choices (device key, not user key).
- Assign, then *Zrušit* fast: the delete must not overtake the upsert (queued saves).
- Assigning while the account is loading: the choice survives the load.
- A user switch while a load is in flight: the old user's answer is ignored (`cancelled`).
- The check list in SQL vs `MUSCLE_CHOICES` (test).
- Live Supabase: the migration is NOT applied by this run; the owner runs it.

### Task 1: migration `supabase/migrations/20261211000000_exercise_muscles.sql`

- [ ] Table, constraints, RLS (four policies), comments like the templates migration.

### Task 2: `src/lib/exerciseMusclesStore.js` (+ tests with a fake client)

- [ ] `musclesFromRows`, `loadExerciseMuscles`, `saveExerciseMuscle` (upsert / delete), `syncExerciseMuscles`
      (load, upload once, mark the device), `withEdits`.
- [ ] Tests: rows sanitised; upsert payload and conflict key; delete on ""; errors thrown; upload only the
      missing names, account wins, key set; no upload when the key is set; failed load leaves the key unset;
      SQL check list equals `MUSCLE_CHOICES`.

### Task 3: wiring in `App.jsx`, demo client

- [ ] Sync effect per user, queued saves in the assign handler, edits during loading, sign-out clearing.
- [ ] Demo: table + array upsert with `ignoreDuplicates`.
- [ ] App tests: assign saves to the table and *Zrušit* deletes; account choices shown after load; local choices
      uploaded once; missing table warns and works.

### Task 4: docs and checks

- [ ] README (feature, table section, limits), PROGRESS entry with "Not verified / needs the owner".
- [ ] `npx vitest run`, `npx eslint .`, `npx vite build`; mutation check; demo build + Playwright on Edge at
      1440 and 375 px.
