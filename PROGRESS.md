# Progress log

## 2027-01-01: a deleted workout still came back

The lock of the 55th run makes tabs take turns. Four ways around it were left, each now a test in `e2e/twoTabs.spec.js` that fails on the old code:
a browser without Web Locks, a first tab so slow that the second goes ahead after 20 seconds, a tab closed while its request is on its way, and one unsaved workout saved from the form in two tabs, which
never used the lock.

- `lib/lateSends.js` notes in the browser which new workouts are on their way, and which were deleted meanwhile. An insert that isn't a duplicate gives its row back, so a tab whose late request
  created the workout again knows it did, and queues deleting exactly that version. That goes through the usual queue: it survives no signal and signing out, and can be taken back.
- When nobody hears that answer (a closed tab, a lost answer), the next load finds the workout and **asks**. Deleting it without asking could lose one that another device put back on purpose.
- The notes are prints of a version without its text, one key each (two tabs writing one list would overwrite each other), and are ignored after a day. A full storage only means the old behaviour.
- Left: a deletion on **another device** while the request is out. This browser can't know of it; that needs a record of deletions in the database.

## 2026-12-30: the muscles table is in the live project

- The owner ran `20261211000000_exercise_muscles.sql`. Compared with the file by reading the database: columns, checks, the unique key, RLS and its four policies are the same.
- Not tried: a choice saved from a signed-in account and seen in another browser.
- `docs/DATABASE.md` also describes the newer fields of an exercise now (`rpe`, `timed`, `superset`, help as a weight below zero).

## 2026-12-30 (84th run): the label of a superset

- In the phone's list *A2* stood on a line of its own when the name after it was long. The name is a button, and a button wraps as a whole. It leaves room for the label now, and stands on the
  line of its first row. Found while recording a demo; the screenshots of #128 only had short names.

## 2026-12-30 (83rd run): the whole workout with one tap

- Starting today's workout took two taps for each exercise. *Přidat všech {n} cviků* adds all that aren't there yet, with last time's working sets and supersets. It starts no rest, as nothing
  has been done, and the focus goes to the first set.
- The numbers are last time's and not the suggestion's: the suggestion is a choice, and it is shown when an exercise is picked on its own.

## 2026-12-30 (82nd run): exercises with help

- *Pull-up (Assisted)* is in the app's own list, but the help of the machine counted as lifted weight: more help was a record and more volume. The import left such sets out.
- `lib/assisted.js`: help is a weight below zero, as in Strong. Every comparison then holds by itself, since less help is a bigger number, and what counts kilograms already took
  such a weight as none. Only texts and the fields of the form had to learn it.
- What was logged as a weight before is read as help when the name says so (*Assisted*): in `readable.js` for workouts and `templates.js`, so the records and the volume of old workouts are
  right too. The rows in the account stay as they are until the workout is edited. That covers Hevy as well, whichever way it writes them.
- As with timed sets, assisted ones don't count when an import looks for workouts it already has.
- Measured on the way: with 3,000 workouts of 18 sets and a processor slowed four times, the app starts in 1.2 s, opening the form takes 0.2 s and a letter typed into a name 45 ms.
  Nothing to speed up.

## 2026-12-30 (81st run): damaged data

- `src/damaged.test.jsx` gives workouts with random damage to every card, the form and the CSV. 54 of 275 checks failed at first: one `null` among the exercises of one workout
  took down the whole app. The database takes any JSON in `exercises`.
- `lib/readable.js` keeps what can be read of a workout before it is shown. The row itself stays as it is and is remembered next to it, because a change is written only over exactly
  that version; an edit then repairs it. The queue of changes takes a damaged version too, as long as it is only compared.
- `components/ErrorPage.jsx`: anything else that fails shows a page with a button, not an empty one.

## 2026-12-30 (80th run): counting down a hold

- `components/HoldTimer.jsx`: 5 seconds to get ready, a beep, the hold, a beep; then the set is ticked off and the rest starts. Ended earlier, the set gets the time it really was.
- The sound is opened by the tap that starts it, because an iPhone doesn't allow one later. The rest timer opened its sound only at its end, so on an iPhone it may have been
  silent; now the tap that starts a rest opens it too. Not heard on a real iPhone, neither of the two.
- A hold isn't kept through a reload: nobody reloads from a plank.

## 2026-12-30 (79th run): the rest of App.jsx in parts

`App.jsx` from 866 lines to about 570, with nothing changed for the lifter and no test changed.

- `lib/useWorkoutEditor.js`: the workout in the open form, its draft and saving it. `save` returns what was saved, and `App` shows the summary.
- `lib/useUser.js`: who is signed in. `lib/useCsvImport.js`: saving a CSV file and taking the last import back.
- Left in `App`: what is on the screen, renaming (it touches everything), and the cards.

## 2026-12-30 (78th run): choosing an exercise

- `lib/exerciseChoices.js`: the list starts with the lifter's own exercises of that type, so a name of one's own is typed only once. *Full body* had an empty list; it has all types now.
- A typed name of a known exercise fills in its numbers, and another name of one is noticed with the matcher of the import.
- The first version filled the numbers in when the field was left. A browser test on the phone size failed on it: the content moved between pressing and releasing the button under it, so
  the tap was lost. Nothing on the page may move because a field lost the focus.

## 2026-12-30 (77th run): a README to read

- The README had 9,800 words and called things by their Czech names. It has about 600 now, with screenshots in English.
- The rest is in `docs/FEATURES.md`, `docs/HOW-IT-WORKS.md` and `docs/DATABASE.md`, with the names of the English interface, taken from `english.js`. A new feature goes to
  `FEATURES.md`; the README changes only when the short version isn't true any more.
- Put right on the way: the limitations still said that supersets, times and RPE are lost on import.

## 2026-12-30 (76th run): a random form

- `components/randomForm.test.jsx`: adds, moves, joins, splits, changes, ticks off and reloads in any order, and compares the form with a much simpler model after each action: names,
  sets, ticked-off sets, supersets and how many times the rest started. 400 rounds of 40 actions found nothing wrong.
- How much it notices: 10 of 12 faults put in on purpose, with the 40 rounds that run in CI (5 s). One of the other two changes nothing; the other is caught by `supersets.test.js`.

## 2026-12-30 (75th run): the workout form in parts

`WorkoutForm.jsx` from 906 lines to 328, with nothing changed for the lifter. No test had to change.

- `AddExercise.jsx`: choosing an exercise and its numbers. What is typed there stays there until it is added, so typing doesn't draw the list of exercises again.
- `LastTime.jsx`: the note, last time, the record, the goal and the suggestion for the chosen exercise.
- `FormExercises.jsx`: the exercises of the workout, ticking off, the order and supersets.
- `lib/exerciseFields.js`: the limits and what is said when they aren't kept.
- `WorkoutForm.jsx` keeps the values that are saved, the draft, the template and when a rest starts.

## 2026-12-30 (74th run): timed sets

- `lib/timed.js`: an entry with `timed: true` has seconds in `reps`. Comparing with last time, the best sets and a stuck lift work by themselves then; volume, the 1RM estimate,
  goals and the repetitions in reserve leave such sets out. A plank written as repetitions before stays that, and the two are never compared.
- An older version of the app still open in a tab shows seconds as repetitions and drops the mark when it changes a set.
- Importing the same Strong or Hevy file again must not double the history, so timed sets don't count when workouts are compared. The price: planks that an earlier import left
  out aren't added to workouts that are already there.
- A set with a time and no distance is a hold up to 10 minutes. Longer is a treadmill and stays out, as cardio does.

## 2026-12-30 (73rd run): supersets

- `lib/supersets.js`: an entry carries a mark (`superset`), and exercises next to each other with the same mark are one superset. Nothing refers to another exercise, so
  nothing has to be repaired when one is moved or removed. No migration: the mark is in the `exercises` JSON, and older versions of the app ignore it.
- The rest starts when nobody in the superset has done fewer sets. Warm-ups aren't part of a round and have their rest as before. If the exercises have different rests of their own,
  the one done last decides.
- Whatever rebuilds entries has to keep the mark: `setLog.js`, `workoutDraft.js`, `templates.js`, both imports and the export. `supersets.test.js` has a test for each.
- An older version of the app that is still open in a tab drops the mark when it changes a set. Nothing else is lost.

## 2026-12-30 (72nd run): stricter accessibility

- The browser tests now check WCAG 2.2 AA and the best practices of axe too, on every page and dialog.
- Found and fixed: no main heading on the desktop layout and the sign-in page, page headers inside dialogs (a screen reader took them for the header of the page), and
  names of exercises that were less than 24 px high to tap.

## 2026-12-30 (71st run): a lock is faster than localStorage

- `e2e/twoTabs.spec.js` failed in 1 of 12 runs, and once was enough to look: the fix of #110 had only made the fault rare. The second tab got the lock and still read
  the queue from before the first one had emptied it, sent the workout again and wrote the old queue back. Tabs are separate processes, and a write to
  `localStorage` reaches the others a little later than the lock does.
- `inOneTab` now waits 150 ms after it gets the lock. No API says when the storage of another tab has arrived; IndexedDB would be exact, and the queue would have to
  move there.

## 2026-12-30 (70th run): the order of exercises

- `moveExercise` in `lib/setLog.js` and two buttons at each exercise in the form. Buttons and not dragging: with a sweaty thumb a scroll would become a drag, and the
  buttons work with a keyboard too. The focus stays on the button that was pressed.

## 2026-12-30 (69th run): a random lifter

- `e2e/randomLifter.spec.js` checks the whole way of a workout, from the form to the account. Over 1,200 random actions of a first version and 40 rounds of
  this one lost nothing and brought nothing back.
- How much it notices: a queue that forgets that a workout may have arrived already was caught in 2 of 16 rounds (seeds 9 and 11, so those run in CI). A
  forgotten earlier version of an edit wasn't in 16 rounds; `workoutSync.test.js` has that. So it is a net under the unit tests, not instead of them.
- `account.js` can lose an answer (`unanswered`), not only a request. Without that the test noticed nothing at all.

## 2026-12-30 (68th run): the plan changes with no connection too

- `lib/pendingPlan.js` keeps a changed plan until the account has it; `useWeeklyPlan` sends it after the next load or when the connection comes back. The last change
  wins, without asking as for workouts: a plan is seven choices, and both versions are easily made again.
- Before the plan was ever loaded on a device it still can't be changed, because the default one would replace the real one.
- The text of #122 said there was a test for turning a phone with the form open. There wasn't; `e2e/turnedPhone.spec.js` is it, and it passes.

## 2026-12-30 (67th run): App.jsx in parts

From 1,564 lines to 866, with nothing changed for the lifter. Moved by a script that cuts whole blocks, so the code is the same as before; what connects them is new.

- `lib/useWorkoutLog.js`: workouts, templates, the queue, sending it, and every write to the account. **All writing of workouts goes through `changeWorkout`
  here**, except an import, which calls `touch()` afterwards.
- `lib/useWeeklyPlan.js`, `lib/useAssignedMuscles.js`, `lib/usePerExercise.js` (goals and notes, which had the same code twice).
- `components/MobileLayout.jsx`, `DesktopLayout.jsx`: they get finished cards. The form, the history and the summary stay in `App`, next to the layout: a
  layout is another component now, and React throws away what is inside when a phone is turned.
- Left in `App`: who is signed in, which form is open and what is in it, and the cards. The form is the next part to move.

## 2026-12-30 (66th run): settings, goals and notes to another device

- `lib/settingsFile.js`: a JSON file with a version. It is read by the functions that clean up what the browser stores, so a file can't do more than a
  hand-edited storage. **Something new kept only in the browser belongs in it too.**
- A file and not a sync: that would need a table, and the owner applies migrations by hand. When there is one, this file shows what it has to hold.
- Not in it: an unsaved workout, the queue of what waits to be sent (it would be sent twice), and the language.

## 2026-12-30 (65th run): a note and a rest for each exercise

- `lib/perExercise.js` is the store goals had, now for anything kept for single exercises in the browser; goals and `lib/exerciseNotes.js` use it.
  Something new of this kind needs a `sanitize`, a state in `App.jsx`, a line in its `storage` listener, and one in `handleRename`.
- *+30 s* and the rest button in the bar keep the general length; only adding an exercise and ticking off a set know which exercise it is.

## 2026-12-30 (64th run): a CSV for the Excel people have, and what the tests of the new libraries miss

- The export in Czech has semicolons and decimal commas. A Czech Excel put the old one into a single column, and 8.5 would have become the 8th of May.
- 449 small changes, one at a time, in the seven libraries of this day (`goals`, `calendar`, `effort`, `workoutSummary`, `renameExercise`, `otherTabs`,
  `progression`): the tests missed 115, most in `goals` (63, and 38 after the new tests; the rest changes nothing one could see, or a round number). They found one real fault: a single counted for more in the summary
  than it does in the 1RM estimate (114 kg once was called better than 100 kg for 5).
- The script isn't in the repository. For the next time: turn off Vitest's module cache (`experimental.fsModuleCache`), or no change is ever noticed.

## 2026-12-30 (63rd run): a summary after saving

- `lib/workoutSummary.js` compares, `WorkoutSummary.jsx` shows it once, after the first save of a new workout (not after an edit, and not when there is only a
  note). It also comes with no connection and says that the workout waits.
- *Lepší / slabší než minule* is the best set by Epley without the limit of 10 repetitions, unlike the 1RM estimate elsewhere: two sets of one exercise are
  compared, and that works for longer ones too. *Slabší* is grey, not red: a lighter day isn't a mistake.
- In tests, `getByRole("dialog")` after saving finds the summary; ask for the form by its name.

## 2026-12-30 (62nd run): renaming an exercise, and joining two

- `lib/renameExercise.js` plans it, `handleRename` in `App.jsx` does it: templates first, then one workout after another through `changeWorkout`, so each is
  written only over the version on the screen. There is no undo of a join, because afterwards nobody knows which sets were whose; the button says so.
- One request for each workout. A single statement in the database would be one step, but it needs a migration.
- Not offered while the workout form is open (it holds its own copy of the names), nor while anything waits to be sent.

## 2026-12-30 (61st run): repetitions in reserve

A review of everything since #108 found three faults, fixed here: a missing file under `/assets` was cached as missing for a year (since #113; now a
day), more weight for an easy set below the rep range, and `?demo=1` broken by changing the language.

- An entry of a workout can have `rpe` (`lib/effort.js`: 10 minus the repetitions left), as Strong and Hevy write it. It is in the `exercises`
  JSON, so there is no migration. An entry stands for equal sets, so a set with its own effort becomes an entry of its own; everything that reads
  entries already puts equal neighbours together again, and the import compares workouts without it.
- `suggestProgression` has two more answers: `limit` (nothing left: the same again) and `easy` (three or more left, and by Epley at least one would be left with the
  next weight). A test goes through all weights and repetitions: it never asks for more than the last set says is possible.
- An older release open in another tab leaves `rpe` out when it changes or sends such a workout. Only the effort is lost.

## 2026-12-30 (60th run): a training calendar

- `lib/calendar.js` and `TrainingCalendar.jsx`: under the plan on the desktop (the plan stays first), under the summary on a phone. As many weeks as fit.
- The shade is the sets of a day next to the lifter's own big days (the 90th percentile), not kilograms: those would make every leg day bright and every arm day pale.
- 18 px squares are small for a thumb. A wrong day is one more tap, and the same days are in the list, so they weren't made bigger at the cost of weeks.

## 2026-12-30 (59th run): the app with an account, in real browsers

Until now the browser tests knew only the demo, and the parts most likely to lose a workout ran in jsdom.

- `e2e/account.js` plays Supabase over rows in memory: password sign-in, the filters the app uses, rows visible only to their owner. `before(request)`
  holds a request or loses it. When the app uses a new kind of filter, it has to be added there.
- Four faults put in on purpose (no lock between tabs, copies left after signing out, a conflict overwritten, one queue for all users) were each caught.
- The test of the installed app offline runs only in Chromium.

## 2026-12-30 (58th run): a content security policy

- `my-react-app/securityPlugin.js` writes the policy into `index.html` at build time, with the hash of the inline script and the address of the
  Supabase project from `VITE_SUPABASE_URL`. **A new outside address (an API, an image host) has to be added there**; the browser tests
  fail on anything it stops, because it is an error in the console.
- They found the first one at once: Vite puts files under 4 kB into the CSS, also fonts nobody uses. Fonts stay files now.
- The headers are in `my-react-app/vercel.json` and `server.js`. `vercel dev` and previews add their own toolbar, which the policy stops; the app isn't affected.

## 2026-12-30 (57th run): a faster start, measured

On a slow phone (1.6 Mbit/s, 150 ms, a 4 times slower processor), median of 5 to 7 cold starts in Edge:

| | first content before | after | kB |
|---|---|---|---|
| demo in Czech | 2.16 s | 1.57 s | 165 → 136 |
| demo in English | 2.09 s | 1.57 s | 178 → 149 |
| sign-in page | 1.57 s | 1.56 s | 162 |
| signed in, first visit | 2.08 s | 2.08 s | 164 |

- Supabase's client is a chunk of its own, so the demo doesn't download it (a quarter of the script). `preloadPlugin.js` puts a small script in
  `index.html` that asks for the one the address needs, and for the English texts, along with the main script instead of after it.
- **Tried and left out**: the form, the settings, the exercise history and the sign-in page loaded later. 13 kB less, and the first content came
  at the same time (1.57 and 2.09 s), because the wait is for round trips and React. It would have cost a wait on the first tap, and a failed download after a new deploy.
- What is left: React itself (the biggest part), and for an account the two answers before the list. On later visits the list comes from the
  browser's copy at once.

## 2026-12-30 (56th run): a goal, and when it could be reached

Plan: `docs/plans/2026-12-30-goals.md`.

- `lib/goals.js`: goals in the browser under `fitness.goals.<user>`, and `goalProgress`. The numbers in it were chosen on simulated lifters, not on real
  logs; change them only together with the simulation in `goals.test.js`.
- An estimate over the goal says *na to už máš* instead of a date (found on the demo: "between tomorrow and tomorrow").
- The demo's smaller lifts go up steadily now. Before, repetitions piled up while the weight stayed (3×24 lateral raises).

## 2026-12-30 (55th run): trying to break the last three features

A separate implementation of the stall rule agreed with `lib/stall.js` over 15,000 random logs (1,685 of them stuck), 2,500 damaged logs rendered
without a crash, and the demo has exactly one stuck lift on each of 800 days. What was wrong:

- **A deleted workout came back.** Two tabs both sent a waiting workout when the signal returned; the slower request arrived after the lifter had
  deleted it. Now one tab sends at a time (`lib/otherTabs.js`, Web Locks). A tab that sleeps with the lock is waited for 20 seconds, then the others go
  ahead: a queue that never leaves the phone would be worse than the old fault. `e2e/twoTabs.spec.js` failed before the fix.
- **The lighter workout wasn't light enough** for 2.75 or 5.5 kg (91 %), so the app kept calling the lift stuck. It was rounded before it was
  rounded down.
- **180 lb after 200 lb didn't count as lighter**: in kg, stored to two decimals, it is a hair over 90 %.

## 2026-12-30 (54th run): English next to Czech

A visitor from abroad couldn't read the live demo. Plan and the decision about keys: `docs/plans/2026-12-30-english-interface.md`.

- **A new text**: write it in Czech inside `t("…")` (`plural` with a number, `msg` in a constant, `rich` with elements in it) and add the English to
  `lib/english.js`. `src/i18n.test.js` says what is missing. Don't put a sentence together from pieces: English has another order.
- The language is in `fitness.language`, not in the preferences: an older release open in another tab would drop a preference it doesn't know.
- The demo's notes are written once, when it opens, so they stay in the language it was opened in.
- Dates and numbers come from `lib/format.js`; nothing else names a locale.

## 2026-12-30 (53rd run): saying when a lift is stuck

*Návrh* asked for more forever, and after a lighter workout it went on from the lighter weight. Plan and the exact rule: `docs/plans/2026-12-30-stalled-lifts.md`.

- `lib/stall.js`: `liftProgress` (one pass over `exerciseSessions`) and `lighterWorkout`. Used by *Návrh* in the form, the exercise's history and
  the records table (*Stojí*). Nothing is stored.
- The thresholds (4 sessions, 14, 21 and 28 days, 90 %) are a choice, not from a study. Try them on a real log before tuning.
- The public demo has one stuck lift, and its other lifts gain a repetition a week while their weight stays.

## 2026-12-30 (52nd run): a demo without an account, and tests in real browsers

The live app showed a visitor only a sign-in form, and everything the browser does itself was checked by hand in Edge. Plan:
`docs/plans/2026-12-30-try-without-account.md`.

- `/?demo` (`lib/demoMode.js`): `supabaseClient.js` loads the in-memory client with half a year of training (`demo/publicDemo.js`) in a chunk
  of its own, which the service worker doesn't save in advance. A query and not a path, because Vercel has no rewrite for this app.
- It runs on the same address as the real app, so `browserStorage()` gives the demo a storage in memory. **Use `browserStorage()`, never
  `localStorage`**: `e2e/demo.spec.js` compares it before and after.
- Playwright on the build (`e2e/`), Chromium and WebKit, with axe on every page. No retries.
- axe found buttons whose spoken name didn't have the text on them (WCAG 2.5.3: someone controlling the phone by voice couldn't say what they
  see): the set buttons, *série*, *rozcvička* and *+30 s*. Fixed.
- The 1RM chart starts with the strongest lift instead of the first in the alphabet.

## 2026-12-30 (51st run): everything about one exercise

"What is my best set of five on squats, and what have I done since autumn?" had no answer in the app. Plan: `docs/plans/2026-12-30-exercise-history.md`.

- `components/ExerciseHistory.jsx`, opened by an exercise's name in the workout list, *Dnes* and the records, and by *Historie* in the form:
  best sets, the 1RM chart (`OneRepMaxChart.jsx`, split from `ProgressChart`) and every session, ten at a time. Always the whole log.
- Best sets are a Pareto front (`bestSets` in `lib/exerciseHistory.js`): a set is there when no other had at least the weight and at least the
  repetitions. Same rules as records: 0.06 kg apart is the same weight, a tie stays with the earlier day, warm-ups are out.
- It is a native `<dialog>` with `showModal()`: focus, Escape and going over the form are the browser's work. jsdom has no `showModal`, so
  `test/setup.js` has a stand-in, and Escape, the backdrop and the returned focus were checked in Edge only.
- The chart's value and change use a decimal comma like the rest of the app (they had a point).

## 2026-12-29 (50th run): warm-up sets, and a rest that survives a reload

Closes next steps 5 and 6. Plan, with what every part of the app does with a warm-up: `docs/plans/2026-12-29-warm-up-sets.md`.

- A warm-up is an entry with `sets: 0, warmupSets: n` (`lib/warmups.js`), not a flag: whatever counts `sets` leaves it out by
  itself, also an open tab with the version before. No migration.
- *Rozcvičovací série* in the form and in the set editor, *+ rozcvička* with proposed warm-ups for plate-loaded exercises
  (`lib/warmupPlan.js`), *Rozcvička: …* in the history, *Dnes* and the form. The import from Strong and Hevy keeps warm-ups.
- CSV: a new last column `warmup_sets`. The import takes files without it, and compares working sets only: otherwise the same
  Strong file would have added its whole history again.
- The rest's end time is kept in the browser and shared by the tabs. It rings within two minutes of the end, in one tab.

After an independent test, fixed:
- A workout with only warm-ups saved offline was lost when a tab with the version before sent the queue, and others lost their
  warm-ups. Such new workouts now wait in `pendingChanges`. Checked in Edge with builds of `main` and of this branch on one
  storage: one and two workouts, both queues at once, an edit and a deletion in either tab, and the other direction (15 runs).
  A second check found one more: deleted in the old version and sent by the new one, such a workout left an empty row in the
  account. Fixed with a test.
- With more tabs open the rest often rang in several. The tab that started it rings now, else the one that gets a Web Lock:
  3 tabs, 20 rounds, one ring each time.
- Saving a template from a workout with only warm-ups says why it can't be.

Checked by running the code of `main` on a workout with warm-ups and working sets: volume, sets per muscle, records, *Použít*,
*Návrh* and templates are right, an edit saves the warm-ups unchanged, a draft loses them, and the new CSV is refused with
the line number. What it still does wrong is listed in the plan.
In Edge with the demo build at 320, 375 and 1440 px: no horizontal scroll, new targets at least 44 px, warm-ups from the keyboard, a rest after a
reload and in a second tab, and one that ended 1 minute, 5 minutes and an hour ago.

Left: the version before hides the set buttons of an exercise with warm-ups. A warm-up heavier than every working set would show
there as a record. Not checked: a real phone (its sleep was only simulated in tests), Safari, Firefox, a real Strong or Hevy file,
the live project.

## 2026-12-28 (49th run): every set as it was done

An exercise was one line, 4×8 · 80 kg, whatever really happened, so the volume, *Minule* and the suggestion were wrong whenever a
set went differently. Plan: `docs/plans/2026-12-28-set-by-set.md`. It also closes next step 6 (editing an exercise already added).

- `lib/setLog.js`: entries of one exercise next to each other are one exercise whose sets differ. The import from Strong and
  Hevy already stored them so, which is why there is no migration, and why drafts, the offline queue, the export and the
  version before keep working.
- `SetList`: a button per set and an editor for the open one, in new and in saved workouts.
- *Minule → Použít* and *Návrh* start from the working sets (`workingSets`): the weight most sets were done with, the fewest
  repetitions with it, and the sets at that weight or up to 10% less. Before, they took the first entry only.
- A template saved from such a workout has one target per exercise.
- Fixed on the way (an older bug): a weight that isn't a multiple of 2.5 kg left in a field, such as 61, stopped the whole save
  with the browser's own message.

After an independent test (1,232 random steps in the browser against its own model of the sets, 4,000 random sequences through the
CSV export and import, 40 random histories in the old and the new version), fixed:
- Deleting "12" digit by digit saved 1 repetition, and typing 101 saved 10. A value that isn't possible now puts back the one from
  before the change, says what is wrong and stops the save. Enter in such a field no longer saves the workout.
- After 3×10 at 80 kg and one set at 75 kg the suggestion was 82.5 kg. Now it is every set at 80 kg first.
- A thousand different sets are written as `900×8, 100×7`.

Left: when an exercise between two blocks of the same one is removed, the blocks join, and the ticked-off sets count from the first.
Going back to the version before keeps the exercises of a draft, but not all of its ticked-off sets. Not checked: a real phone,
Safari, Firefox, a screen reader, the live project.

## 2026-12-28 (48th run): a long history no longer slows the app down

A flame graph with 2,000 workouts (Edge, CPU slowed 4x) showed where the time went: making a date or number formatter
again for every value, and doing all the statistics again on every render of `App`, which the rest timer caused each second.

- `lib/format.js` makes each formatter once. Dates are formatted in UTC, so a change of time zone while the app is open
  can't show another day.
- The rest timer's seconds live in `RestClock`, not in `App`: a tick redraws only the clock.
- `App` goes through the log only when the log, the filter or the day changes; the cards of the dashboard are memoized,
  and the form keeps what it read from the log while the note or the numbers are typed.
- Script time, medians of 12 rounds, 2,000 workouts (500 in brackets): a second of the rest timer 513 -> 6 ms (196 -> 6), saving a workout
  1612 -> 125 ms (560 -> 74), opening the form 893 -> 62 ms (292 -> 45), a reload up to the list 1660 -> 253 ms (694 -> 188).
  With layout and painting the gain is smaller: the reload 2220 -> 601 ms, saving 2033 -> 364 ms.
- The HTML of 69 screens (three time zones, both layouts, damaged rows too) is the same as before. `renders.test.jsx` counts the
  passes through the log.
- Looked at and left: loading *Nastavení* and the imports only when opened would take under 4% off the main file.
- Not checked: a real phone, the live project.

## 2026-12-27 (47th run): 14% less JavaScript to download

- Measured first: about a third of the code (before minifying) is supabase-js, and about 40% of that is its Realtime, Storage and
  Edge Functions clients, which the app never calls but supabase-js always creates. A Vite alias now puts
  `src/lib/unusedSupabase.js` in their place: the main file went from 590 to 501 kB (174.2 to 150.4 kB gzipped). Using one of
  them throws an error that says where to turn it back on.
- Checked in Edge with production builds of both versions against a fake Supabase server: sign-in, loading, offline reload
  and sign-out give the same requests, tokens and text. Start-up script time (CPU slowed 4x, 12 rounds each) had a median of 186 ms
  before and 175 ms after, but the ranges overlap.
- Left alone (until the 48th run): the rest timer re-renders the whole app each second, but with 491 workouts that costs 12 ms a second.
  Typing in the form doesn't re-render the app.
- Not checked: the live project.

## 2026-12-24 (46th run): ticking off sets while training

The rest timer and the sets per muscle against last week were already there; counting sets during a workout wasn't.
Plan: `docs/plans/2026-12-24-tick-off-sets.md`.

- `SetTracker`: one button per exercise for the next set, which also starts the rest, and one to take a set back. The
  count is a separate `done` in the draft (`lib/workoutDraft.js`), so it can't get into a saved workout, the queue or
  the comparison of versions.
- Fixed on the way (an older bug): crossing 760 px, e.g. turning a large phone, moved the form to the other layout as
  a new one, so everything added since it was opened disappeared from it, and the next change overwrote the draft. The
  dialog now has a key and stays the same.
- Checked in Edge with a demo build at 1440, 375 and 320 px. Not checked: a real phone, a screen reader, the live project.

## 2026-12-24 (45th run): the history works with no signal, and records are marked

Chosen from next step 5. Plan: `docs/plans/2026-12-24-device-copy-and-records.md`.

- `lib/deviceCopy.js`: the workouts, plan, plan history and templates of the last visit in `localStorage`, per user.
  `App` keeps the workouts and templates in one state keyed by user, so a late answer can't reach another user's copy.
  *Minule*, *Návrh*, *Dnes*, templates, records and the plan work offline; an edit made from the copy goes through the
  existing queue and its conflict check.
- Decision about shared devices: signing out (or an ended session) removes every copy. The queue and the draft stay,
  because they are the only version of what they hold.
- `lib/records.js`, `RecordMark`: the entry that holds the heaviest weight or the best estimated 1RM is marked in the
  history, *Dnes* and the form, and the form shows what to beat. A repeated record now keeps its first day in the
  records table too (it had the last one). Weights rounded by the form (61.25 -> 61.3 kg, 100 kg -> 220.5 lb) don't count.
- Mutation check: 14/16 killed at first; both survivors were missing tests, now added.
- Checked in Edge with a production build, the real service worker and a fake Supabase server, the browser offline: reload,
  history, plan, a new workout from last time's numbers, reconnecting, signing out; no page errors, no horizontal scroll at
  1440, 375 and 320 px. Not checked: a real phone, Safari, Firefox, the live project.

## 2026-12-22 (44th run): installable, edits and deletions with no signal, all muscles' trend

Chosen from next steps 3 and 5. Plan: `docs/plans/2026-12-22-install-and-edits.md`.

### Installable app

- `public/manifest.webmanifest`, icons (192, 512, maskable 512, Apple touch 180) drawn from the new `public/icon.svg`, which
  also replaces Vite's logo as the favicon. About 14 kB more in the offline files.
- `lib/installApp.js` (the browser's prompt, Safari on iPhone and iPad), `InstallOffer` on the overview, a row in Settings.
- Checked in Edge: `Page.getInstallabilityErrors` empty and the offer shown by the browser's own event; updating from the
  build on `main` to this one, back, and again, opening offline after each. Not checked: a real iPhone or Android phone.

### Editing and deleting with no signal

- `lib/pendingChanges.js` (one change per workout: the version it was made on, versions that may be in the account, the
  new one) and `lib/workoutSync.js` (conditional writes, sending both queues). `App` keeps the account's workouts and
  lays the queue over them, so stats, records and the plan count what waits, and a deletion is out at once.
- Conflicts are decided in the workout's card; on a phone the overview says when one waits. Both come first in the list,
  whatever the filter or page.
- Fixed on the way: a load that started before a save could put the old version back on screen; a queue sent from
  another tab left this one with old data.
- Five existing assertions changed on purpose: waiting workouts now have the edit and delete buttons, and a deletion
  that fails for lack of a connection is queued (that test now uses a server error).
- Mutation check: 33/37 killed. One survivor was a real bug (an edit made during a repeated send could replace a version
  from another device without asking), one a missing test, both fixed; the other two only save a request or a repaint.
- Checked in Edge with production builds, `server.js` and a fake Supabase server with jsonb-like comparison: all of the
  above, two tabs, signing out with a change waiting and another user, going back to the build on `main` with a change
  waiting and forward again. The conditions were run as SQL on a local PostgreSQL 17. Not checked: the conditions
  through a real PostgREST or the live project, which this run doesn't touch.

After an independent test against PostgREST 13 and PostgreSQL 17 (the conditions work there), fixed:
- Tapping *Uložit trénink* twice, or again after a lost answer, stored the workout twice (also before this run).
- A second edit saved before the answer to the first was reported as a conflict with "somewhere else".
- With a full browser storage a real conflict asked to retry once online; it now says what happened and shows the
  account's version.
- A write blocked for the text in its address (a firewall, a length limit) is repeated without it, comparing first.
- A running rest timer made the page 18 px too wide at 320 px (also before this run).

### All ten muscles' eight weeks in one table

- `muscleTrends` in `lib/muscles.js` (the single trend is now one row of it) and the table under *Trend partie*. It follows
  the week picker. Every number fits its cell at 375 and 320 px. The names and texts were checked in the accessibility
  tree, not with a screen reader.

## 2026-12-22 (43rd run): the app opens with no signal, and a refused workout can be thrown away

Chosen from next step 5. The queue (42nd run) only helped while the page was already open.
Plan: `docs/plans/2026-12-22-offline-app.md`.

Done:
- `public/sw.js` (replaces `rest-sw.js`, also in browsers that have it) and `appShellPlugin.js`: the built page,
  scripts, styles and icon are saved at install; only those files are ever answered or stored. All files or
  nothing, also when the page and the files come from two deploys.
- `lib/appUpdate.js`: a new version waits and is offered (*Načíst novou verzi*), never over an open form, a running
  rest or the five minutes after them. Another tab isn't reloaded, only offered the same.
- `lib/session.js`: an access token that expired and can't be renewed offline used to sign the lifter out (supabase-js
  reports no session), so the app would have opened on the login page. Loads and saves now check the session
  first, so nothing goes out with the anonymous key. Signing out works offline.
- What failed to load for lack of a connection loads when it comes back. After a failed load the plan can't be
  edited: it shows the default one, and saving it would have replaced the real one.
- Queue: a refused workout (400, 403, 409, 413, 422) keeps the server's reason, no longer blocks the ones after it, and
  has *Zahodit*. A full queue refuses the 21st workout instead of silently dropping the oldest.
- Hand-assigned muscles chosen while the account can't be reached are saved to it on reconnecting.

Three existing tests changed on purpose: the full queue, the text of a failed load without a connection, and the URL of
the notification's worker.

Tests: 37 new (621 in total). Mutation check: 19/20 killed; the survivor (answering a POST navigation from the cache) was a test
that sent the wrong request mode, now fixed.

Verified (Node 26): ESLint clean, `vite build` OK, server tests 12/12. Browser: Playwright on Edge against `server.js`
with production builds and a fake Supabase server, both servers stopped and the browser offline: taking over from
`rest-sw.js`, opening offline with an expired token, saving, a second offline reload, reconnecting, a refusal and
throwing it away, an update with a half-typed workout in another tab, signing out offline, another user, the demo under
`/demo/` beside the other build. 1440×900 and 375×812, no horizontal scroll at 375, no page errors.

Not verified: a real phone, Safari and Firefox, the live Supabase project, a system notification through the new worker.

## 2026-12-18 (42nd run): a new workout saved with no signal is queued, not lost

Chosen from the roadmap's next idea after the draft (41st run): in the gym the signal often drops, and saving then
showed an error and left the lifter holding the dialog open until the connection came back.
Plan: `docs/plans/2026-12-18-offline-save.md`.

Done:
- `src/lib/pendingWorkouts.js`: `isNetworkError` (offline flag or the fetch failure messages of Chrome, Firefox,
  Safari and Node), `loadPending`/`addPending`/`removePending` (sanitized with the draft's rules, real date and id
  required, at most 20, same id replaces), `pendingRow`, `pendingText` (Czech plural).
- `App`: a new workout gets `crypto.randomUUID()` as its id (skipped where it doesn't exist, plain http); a network
  failure queues it, clears the draft and closes the dialog; the queue is merged into the loaded list (also when
  loading fails) and sent oldest first with `upsert(..., { onConflict: "id", ignoreDuplicates: true })` after
  loading, on `online` and on *Odeslat teď*, one run at a time, skipped while `navigator.onLine` is false.
- `WorkoutList` and `TodayCard`: *Čeká na připojení*, no edit/delete/template actions for a queued workout.
- Demo client: `insert` keeps an id the row brings, like PostgREST.
- One existing test changed on purpose: *when saving fails, the form stays open* used *Failed to fetch*, which now
  queues; it uses a server error instead.

Tests: 22 new (584 in total). Mutation check: 16/17 killed; the survivor is the defensive `pending` guard in
`handleEditWorkout`, which no button can reach any more.

Verified (Node 26): `vitest run` 584/584, ESLint clean, `vite build --mode demo` OK. Browser: playwright-cli on Edge,
demo build, a queued workout with `navigator.onLine` stubbed to false at 1440×900 and 375×812 (line and mark shown,
no actions on the card, week plan counts it, no horizontal scroll, 44 px button), then `online`: sent, queue key
removed, edit button back, 0 console errors or warnings.

Not verified: a real phone losing signal against the live Supabase project (the demo client has no network, so the
failure path was driven by tests and the reconnect by a stubbed `onLine`).

## 2026-12-13 (41st run): an unsaved new workout survives a reload

Chosen outside the next-steps list (steps 1, 3 and 4 need the owner or a phone; step 2 is a schema decision): the
workout form is open for the whole session at the gym, and its values lived only in React state, so a phone dropping
the background tab, a reload or a tap outside the dialog lost every exercise typed in.
Plan: `docs/plans/2026-12-13-workout-draft.md`.

Acceptance criteria:
- A new workout (not an edit) is kept in `localStorage` (`fitness.workoutDraft.<userId>`) after each change once it
  has an exercise or a note; emptying it removes the key. Opening the form writes nothing.
- *Nový trénink* (desktop, the + button, *Začít …*) opens with the draft and a status line
  *Neuložený trénink z 13. 12. ve 14:05 je zpátky.* with *Zahodit*, which starts today's workout and keeps the
  focus in the dialog.
- Saving removes the draft, a failed save keeps it; closing the dialog keeps it (decision: a tap outside closes it
  too easily, and the restored form says how to throw it away).
- A broken or foreign value in storage is ignored; storage that throws never breaks the form.

Done:
- `src/lib/workoutDraft.js`: `sanitizeDraft` (real date, known type, exercises with whole sets/reps 1–100,
  weight 0–1000 kg, distinct ids, at most 50; note up to 2000 characters), `loadDraft`, `saveDraft`, `clearDraft`,
  `draftRestoredText` (Czech *v* / *ve* by the hour).
- `WorkoutForm`: `onDraftChange` (reports only values that differ from the last reported ones, starting from the
  initial ones), `restoredDraft` + `onDiscardDraft` (the status line), `focusOnMount`.
- `App`: loads the draft when a new workout opens, writes it for new workouts only, clears it on a successful save
  and on *Zahodit* (the form remounts through its key).

Tests: 17 new (562 in total): the storage module (round trip, per user, sanitizing, caps, throwing storage, the
sentence) and the app on the demo client (reload brings it back, save clears it, closing keeps it and *Zahodit*
restarts, a failed save keeps it, editing doesn't touch it, opening and reopening don't rewrite it).
Mutation check: 9/9 killed (one survived at first: reopening a restored draft rewrote its time; a test now checks it).

Verified (Node 26): `vitest run` 562/562, ESLint clean, `vite build` passes (only the existing chunk-size note).
Browser: `vite build --mode demo` served by a scratchpad node:http script, playwright-cli on Edge at 1440×900 and
375×812: two exercises and a note, reload, *Nový trénink* showed them with the status line; *Zahodit* emptied the
form and the key, focus on the dialog. No horizontal scroll, no console errors or warnings.
Own review: fixed one slip (two *Použít* buttons had lost their `btn-small` class while editing); three nits
documented or left (see README limits).

Not verified: a real phone dropping the tab (the reload in Edge stands in for it).

After the merge, main CI failed once in `WorkoutList` (*a failed save keeps the form with the error; Escape closes
it*), a test this change didn't touch. Root cause: saving disables the template name field and buttons, so the focused
*Uložit* loses the focus, and nothing gave it back after the error; Escape then went to `<body>`, not the form. jsdom 31
only sometimes applies that, hence the flake; in a browser Escape did nothing after a failed template save. Fixed in a
follow-up PR: the field takes the focus back when the error shows; the test now checks the focus (it failed every time
before the fix).

## 2026-12-11 (40th run): eight-week trend in the sets-per-muscle card

Chosen from next step 3, second half: the card compared a week only with the one before it, so a lifter couldn't
see whether a muscle was climbing into the 10–20 band over a block or slipping out of it.
Plan: `docs/plans/2026-12-11-muscle-trend.md`.

Acceptance criteria:
- Under the rows, *Trend partie* with a select of the ten muscles and eight bars (oldest left) over the 10–20
  band, each with its number and the week's start date. Below the band muted, in or above it accent, like the rows.
- The eight weeks end with the week the card shows (this week by default; the week picker moves the trend too),
  and that week has the dashed outline of the current week in the plan-adherence chart.
- A muscle's name in the rows is a button (`aria-pressed`, `aria-controls` the trend) that picks it; until the
  lifter picks one, the trend shows the muscle with the most sets in the shown week (card order on a tie).
- Decision: weeks before the first logged set (`firstWeek`, the picker's bound) are empty slots, a dash and no
  bar, read as *bez záznamu*, not zeros (which would read as skipped training) and not omitted (the chart would
  change width and the dates would jump). A later week without the muscle is a real 0.
- Accessible: the bars are an `ol` named *Série na partii {muscle} za 8 týdnů*, each item reads e.g.
  *Týden od 9. 11.: 12 sérií, v pásmu*; the select and the name buttons work from the keyboard.

Done:
- `muscles.js`: `muscleTrend(workouts, muscle, { weeks, today, assigned })`, the same counting as
  `weeklyMuscleSets` (hand assignments, primary 1, secondary ½), one pass over the log.
- `MuscleVolume`: `MuscleTrend` below the rows; row names became buttons. `App.css`: `.muscle-trend*` built from
  the adherence week bars' sizes and the rows' band colours (existing tokens only), the band one strip across
  all eight tracks; underline on hover only where hovering exists.
- One existing assertion narrowed: the read-only card's "no select" check now means no *assignment* select
  (`Partie pro …`), since the trend's select is there in read-only mode too.

Tests: 17 new (545 in total): the trend's weeks, ½ sets, Sundays, `null` before the first set vs 0 after,
an empty and an older log, hand assignments and `none`, invalid dates and set counts, parity with
`weeklyMuscleSets` for all ten muscles, a custom length; in the card the default muscle and the tie, the
item texts, the bar heights and band position, the select, tapping and Enter/Space on a name, the week picker,
no trend in the empty state.
Mutation check: 19/19 killed (counting, ½, the `null` bound three ways, Sunday bucketing, the window,
assignments, set sanitizing, the default and tie, the pick, the week picker, `aria-pressed`, the name button,
the scale, the band, bars on empty weeks, the shown-week mark, zero vs empty).

Verified (Node 26): `vitest run` 545/545, ESLint clean, `vite build` passes (only the existing chunk-size note).
Browser: `vite build --mode demo` served by a scratchpad node:http script, Playwright on Edge at 1440×900 and
375×812 (*Partie* tab / *Tréninky → Pokrok*): the default trend (*Hýždě*, 10 sets for seven weeks, 7 this
week), tapping *Záda* (pressed, the select follows), Enter on *Biceps*, the select to *Kvadricepsy* (5,5 a week,
fractional values shown), four weeks back with the picker (three *bez záznamu* weeks before the demo log starts),
bars inside their 56 px tracks, the purple, emerald and mono accents (mono with compact density). No horizontal
scroll, no console errors or warnings.

Not verified: the app has one (dark) colour scheme, so there was no light theme to check; a screen reader
(the names and texts were checked in the accessibility tree only).

Next steps (see the list at the end for the whole order):
1. Apply the `exercise_muscles` migration to the live project (owner) and check a choice on two devices.
2. If wanted: the average of the trend's weeks with data next to the select, or all ten muscles' trends as a small table.
3. A real rest notification on an Android phone.

## 2026-12-11 (39th run): hand-assigned muscles in the account

Chosen from next step 3: muscles assigned by hand (37th run) lived only in the browser's preferences, so a lifter
who logs on the phone and looks at the card on a laptop had to assign every custom name twice, and a cleared
browser lost them. They are now kept in the Supabase account, like templates and the plan history.
Plan: `docs/plans/2026-12-11-muscles-in-account.md`.

Acceptance criteria:
- A choice in the *Partie* card is saved to `exercise_muscles` (upsert on `user_id,exercise_name`); *Zrušit*
  deletes the row. Saves run in order, so a quick assign-then-undo can't reach the database reversed.
- Signing in loads the account's choices into the card (and the browser's copy in `preferences.exerciseMuscles`).
- The first load on a device uploads the browser's earlier choices that the account lacks (`ignoreDuplicates`:
  the account wins on a name it has) and marks the device (`fitness.exerciseMusclesInAccount`); later loads
  upload nothing. The mark is per device, so a second person signing in on the browser gets nothing of the first.
- A choice made while the account is still loading survives the load (found while planning: the load's answer
  would have replaced it). The app starts a second sync when the session confirms a stored user; the device
  mark is read before the load, so a mark set by the first sync meanwhile can't make the second one skip the
  upload and replace the browser's choices with an account that doesn't have them yet (found while debugging the browser check; both uploads are
  idempotent).
- Without the table: a console warning, the browser's copy works as before, no saves are tried; a failed save is
  only warned about. Sign-out clears the browser's copy once it mirrors an account.

Done:
- Migration `20261211000000_exercise_muscles.sql`: table, checks (name trimmed, 1–100 characters; muscle one of
  the ten ids or `none`), unique `user_id` + `exercise_name`, RLS for select, insert, update and delete.
- `src/lib/exerciseMusclesStore.js`: `musclesFromRows`, `loadExerciseMuscles`, `saveExerciseMuscle`,
  `syncExerciseMuscles`, `missingFromAccount`, `withEdits`, `createSerialQueue`, `browserCopyIsFromAccount`.
- `App`: the load per user, `handleAssignMuscle` (browser at once, account through the queue), sign-out.
  Demo client: an empty `exercise_muscles` table; upsert takes an array and `ignoreDuplicates`, like PostgREST.
- README: the feature, the table, the limits; the migrations table also lists the templates migration and
  marks both 2026-12-01 migrations as applied (it still said the plan history wasn't).

Tests: 19 new and 1 extended (528 in total): the store with a fake client (rows, upsert and delete calls, errors,
upload once, account wins, device mark, a mark set by another sync during the load, no storage, the queue; the SQL check list equals `MUSCLE_CHOICES`) and the
app on the demo client (assign/undo reach the table, load + one-time upload + no second upload + sign-out,
a choice during a slow load, the missing table, a failed save).
Mutation check: 16/17 killed. The survivor swaps `{ ...missing, ...account }` to `{ ...account, ...missing }`,
which is equivalent (`missing` never has a name the account has).

Verified (Node 26): `vitest run` 528/528, ESLint clean, `vite build` passes (only the existing chunk-size note).
Browser: `vite build --mode demo` served by a scratchpad node:http script, Playwright on Edge at 1440×900 and
375×812 (*Tréninky → Pokrok*): a browser with *prowler push → quads* in the preferences and no device mark loaded,
the device was marked; *Prowler Push* and *Yoke Walk* logged; *Přiřazeno ručně* showed *Prowler Push: Kvadricepsy*;
*Yoke Walk → Nepočítat* stored; sign-out emptied the browser's copy; signing in again brought both back from the
(in-memory) account. No horizontal scroll, no console errors or warnings. (A first run lost the choice: the
script wrote localStorage while the previous page was still syncing; it now writes it on a 404 page of the origin.)

Not verified / needs the owner: the migration was **not** applied to the live Supabase project (by design: the
owner applies it). Until then production keeps the choices in the browser and logs
*Přiřazené partie se nepovedlo načíst z účtu…* once per sign-in. To apply: run
`supabase/migrations/20261211000000_exercise_muscles.sql` in the SQL editor, reload the signed-in app and check
that the console has no warning and that a choice made in *Partie* shows up on a second device. Also not tried:
two devices against a real project (covered by the demo client only).

## 2026-12-11 (38th run, scheduled): older weeks in the sets-per-muscle card

Chosen from next step 3: the card showed only this week and last, so a lifter couldn't look back at a lighter
week, and a name logged last week under *Nezapočítáno* couldn't be assigned once the week had turned.
Plan: `docs/plans/2026-12-11-muscles-week-picker.md`.

Acceptance criteria:
- *Předchozí týden* / *Další týden* (chevron icon buttons) in the card head; the label says *Tento týden*,
  *Minulý týden* or *Týden* + dates and is `aria-live`. Away from this week, *Tento týden* jumps back.
- *Další týden* is disabled on this week, *Předchozí týden* on the oldest week with a logged set; reaching an end
  moves the focus to the other button. A log that starts this week has no picker.
- In an older week the bars, the *minule* mark (now "the week before"), *Nezapočítáno* and *Přiřazeno ručně*
  follow that week, and assigning there works as before.
- Nothing in the two weeks shown but an older log: the empty text comes with the picker (it was a dead end).

Done:
- `muscles.js`: `firstWeek(workouts)`. `MuscleVolume`: the offset in state, clamped to this week when the log
  has nothing older left (found in review). `Icon`: chevrons. `App.css`: `.muscles-nav`, 44 px on phones; the
  legend moved to its own line under the head.

Tests: 12 new (509 in total). Mutation check: 11/11 killed (two survived at first, the *Tento týden* button after
one step and the empty log without a label; assertions added).

Verified (Node 26): `vitest run` 509/509, ESLint clean, `vite build` passes. Browser: demo build served by
`vite preview`, playwright-cli on Edge at 1440 px (*Partie* tab, two weeks back, focus kept) and 375×812
(*Tréninky → Pokrok*, buttons 44 px, no horizontal scroll, no console errors).

## 2026-12-09 (37th run, scheduled): assigning a muscle by hand

Chosen from next step 3: since the 36th run, a custom exercise the rules don't know (*Sled Push*, *Turkish Get-up*)
was named under *Nezapočítáno* but could never count, so the card was wrong every week for anyone with such names.
Plan: `docs/plans/2026-12-09-assign-muscles.md`.

Acceptance criteria:
- Each name under *Nezapočítáno* has a select (*Partie pro Sled Push*): the ten muscles or *Nepočítat (kondice)*.
  Choosing saves at once; the sets count for that one muscle as primary; *Nepočítat* just stops listing it.
- The choice is kept in the preferences (`exerciseMuscles`, sanitised like the other per-exercise maps) and listed
  under *Přiřazeno ručně* with *Zrušit* while this or last week's log uses the name.
- Focus: to the next unknown name's select (or the one above), else to the new *Zrušit*; *Zrušit* returns it to the
  select. Assigning the only logged name to *Nepočítat* keeps the card (found by a test: it fell back to the empty
  state and lost the undo).

Done:
- `muscles.js`: `MUSCLE_CHOICES`, `musclesFor(name, assigned)`, `weeklyMuscleSets(…, assigned)`, `assignedIn`.
- `preferences.js`: `exerciseMuscles`, `sanitizeExerciseMuscles`, `withExerciseMuscle`. `MuscleVolume`: the lists,
  `App`: the wiring. README: the feature, how a choice counts, limits.
- Also fixed: a long custom name made the 1RM chart's exercise select (`.progress-head`) wider than a 375 px screen
  (74 px of horizontal scroll); it now shrinks (`min-width: 0; max-width: 100%`).

Tests: 14 new and 2 changed (497 in total). Mutation check: 9/9 killed (one survivor, focus to the name above,
was killed by a new test).

Verified (Node 22): `vitest run` 497/497, ESLint clean, `vite build` passes. Browser: demo build served from a
scratchpad script, Playwright on Edge at 1440 px and 375×812: two custom workouts logged, *Sled Push* → Kvadricepsy
added 4 sets, focus moved to the next select, `exerciseMuscles` stored, no console errors, no horizontal scroll.

## 2026-12-05 (36th run, scheduled): sets per muscle group

Chosen because the app measured volume only as kg × reps per workout, which can't tell whether a muscle got enough
work in a week. Weekly hard sets per muscle is how lifters usually plan volume, and Hevy and similar apps show it;
here it was missing completely. Counting follows the fractional method from Pelland et al. (2024).

Acceptance criteria:
- `musclesFor(name)` gives primary and secondary muscles for every built-in exercise and for custom names by the
  movement in them; conditioning (burpee, rowing machine) counts for nothing; anything else is `null`.
- `weeklyMuscleSets(workouts, today)` sums this week's (Mon–Sun) and last week's sets per muscle: primary 1,
  secondary 0.5; invalid set counts add nothing; this week's unplaceable names are returned with their sets.
- A card with a bar per muscle (10–20 band, last week as a mark and a number, zone in the accessible text), an empty
  state, and the *Nezapočítáno* line. Desktop: a *Partie* tab between the plan and the records. Mobile: under
  *Pokrok*. It uses the whole log, so the history filter doesn't change it.

Done:
- `src/lib/muscles.js` (`MUSCLES`, `TARGET_SETS`, `musclesFor`, `weeklyMuscleSets`, `targetZone`).
- `src/components/MuscleVolume.jsx` and its styles (rows on a CSS subgrid, so each stays a list item).
- `App`: the tab and the mobile card. README: feature, how it works, limitation.

Tests: 18 new and 2 changed (483 in total): the map (every built-in name, rule order, word-only *lat*), the weekly
sums and boundaries, invalid set counts, unknown names, the zones; the card (rows, zones, last week, the empty state,
the unknown line with Czech plurals); the app (a saved 4-set bench workout adds 4 chest sets; filtering to Legs
leaves it). Mutation check: 14/15 killed; the survivor adds *reverse* to the chest fly rule, which the earlier
shoulder rule already catches (equivalent).

Verified (Node 22): `vitest run` 483/483, ESLint clean, `vite build` passes. Browser: `preview_start` was declined in
the scheduled run, so a demo build was served from a scratchpad script and driven with Playwright (Edge): the
*Partie* tab at 1440 px and *Pokrok* at 375×812 render all ten rows, no console errors, no horizontal scroll.

## 2026-12-01 (35th run, interactive): undoing the last import

The owner picked the undo from the proposals. A wrong kg / lb choice for a Strong file or a bad name match meant
deleting every imported workout by hand.

Acceptance criteria:
- After a successful import the app remembers its workouts' ids, the file name and the time, per user, in the
  browser (`localStorage`, like the settings), so the undo survives a reload.
- Settings → Účet shows *Poslední import: strong.csv, 1. 12. 14:05 – 12 tréninků* and *Vrátit import*; the count is
  of the import's workouts still there (deleted by hand since: not counted). Nothing is shown without one.
- *Vrátit import* asks in the row (*Smazat 12 tréninků z tohoto importu? Nejde to vrátit.*, focus on *Zrušit*,
  Escape cancels); *Smazat* deletes them, says *Import vrácen: smazáno 12 tréninků.* and focuses *Nahrát CSV*.
- Deleting goes in batches of 100 ids (PostgREST puts an `in` filter into the URL). A failed batch keeps what was
  already deleted out of the list, keeps the rest as the last import and shows the error in the question.

Done:
- `src/lib/lastImport.js`: `sanitizeLastImport`, `loadLastImport` / `saveLastImport` / `clearLastImport`,
  `presentImportIds`, `deleteWorkoutsByIds`.
- `App`: the record in state per user (read again when the user changes, without an effect), saved by
  `handleImport` (which now gets the file name), `handleUndoImport`. `Settings`: `UndoImport`; the success note
  now comes before the undo offer. The demo client supports `.in()`.
- README: the feature and its limits (last import only, this browser only).

Tests: 15 new and 1 changed (465 in total): the record (sanitising, per user, reload, broken storage), the ids still
present, batched deletes and a failed batch; Settings (the line, confirm / cancel / Escape focus, undo with the
focus on *Nahrát CSV*, a failed undo); the app (import 3, delete 1 by hand, undo the other 2, nothing left to undo,
the stored record and its removal; a failed undo keeps the workouts and the offer). Mutation check: 11/11 killed
(two after adding the stored-record assertions).

Verified (Node 22): `vitest run` 465/465, ESLint clean, `vite build` passes. Browser (`npm run demo` from the
worktree): imported a 2-workout file, the row said *Poslední import: notebook.csv, 1. 12. 16:24 – 2 tréninky* with
the record in `localStorage`; *Vrátit import* → *Smazat* took the export count from 26 to 24, said *Import vrácen:
smazáno 2 tréninky.* and removed the record; no console errors. At 375×812 a long file name wraps, no horizontal
scroll.

## 2026-12-01 (34th run, interactive): the plan of each week in the adherence chart

The owner picked next step 3. With the plan history live, a past week can be measured by a different plan than
the one on screen, so *3 z 3* next to today's five-day plan looked wrong without saying why.

Acceptance criteria:
- Each week's bar has a tooltip (`title`) with its result and the plan it was measured by, as training days with
  their type (*plán Po Push · Út Pull · St Legs*), plus *(jiný než teď)* when that plan isn't today's.
- Tapping a bar shows the same text in the line under the chart (phones have no hover).
- The button's accessible name stays short (*Týden od 19. 10.: 3 z 3*); the plan is its description.
- A week without planned training keeps *bez plánovaných tréninků* without a plan list.

Done:
- `weeklyPlan.js`: `planSummary(plan)` (*jen volno* for a rest week).
- `adherence.js`: every week from `weeklyAdherence` carries `plan` (seven types) and `samePlan`.
- `PlanAdherence`: `weekDetail` for the tooltip and the detail line.
- README: the feature line.

Tests: 5 new and 1 changed (450 in total): `planSummary`, `plan` / `samePlan` per week, the tooltip and detail line
with and without history, *(jiný než teď)* only for weeks with another plan, and no plan for a rest week. Mutation
check: 7/8 killed; the survivor showed that the *not the current week* condition was redundant (the current week
always uses today's plan), so it was removed.

Verified (Node 22): `vitest run` 450/450, ESLint clean, `vite build` passes. Browser (`npm run demo` from the
worktree; the demo history switches from three to five days a week two weeks ago): the bars from 12. 10. to 9. 11.
say *3 z 3 · plán Po Push · Út Pull · St Legs (jiný než teď)*, 16. and 23. 11. *3 z 5 · plán Po Push · Út Pull · St
Legs · Pá Push · So Pull*; at 375×812 the line under the chart wraps to two lines, no horizontal scroll.

## 2026-12-01: both migrations are live

The owner ran `20261124000000_weekly_plan_history.sql` and `20261130000000_workout_templates.sql` in the Supabase
SQL editor. Checked in the production app (signed in by the owner in the browser pane, nothing saved): after a
reload, `workouts`, `weekly_plans`, `weekly_plan_history` and `workout_templates` all answered 200, the console had
no warnings, and Settings showed *Šablony tréninků: Zatím žádné …* instead of the missing-table message. So past
weeks are now measured by their own plan, and templates are saved to the account.

## 2026-11-30 (33rd run, interactive): workout templates

The owner chose templates from the proposals, stored in the account (Supabase) rather than the browser. Logging
the same split every week meant building it from the planned type's last workout; a template keeps a chosen
version (*Push A* vs *Push B*) with its target numbers.

Acceptance criteria:
- A workout in the history can be saved as a template under a name (default: its type) from its card; an empty or
  over-40-character name is refused in the card, a taken name (any case) says it will be replaced and keeps its
  spelling, a failed save keeps the form with the error. Workouts without exercises have no bookmark.
- In a new workout (not when editing), *Šablona* lists the templates; picking one sets the type and replaces
  *Dnešní cviky* with *Cviky ze šablony …*. An exercise gets last time's numbers, or the template's without
  history; the template's target is shown with *Použít* in the same box as *Minule*.
- Settings → Trénink lists the templates (type and exercises) and deletes one after a confirmation in its row.
- Stored in `workout_templates` with RLS (migration `20261130000000_workout_templates.sql`, not applied to the live
  project: owner). Without the table the app works on without templates and Settings says why.
- Keyboard: the name field gets the focus, Enter saves, Escape cancels; the focus goes back to the bookmark after
  saving or cancelling, and to the next template's trash button after a delete in Settings.

Done:
- `src/lib/templates.js`: `normalizeTemplate`, `templateFromWorkout`, `templateNameError`, `templateSaveName`,
  `withTemplate`, `loadTemplates` / `saveTemplate` (upsert on `user_id,name`) / `deleteTemplate`.
- `App`: templates state and loading, save and delete handlers. `WorkoutList`: bookmark + inline `TemplateForm`.
  `WorkoutForm`: `templates` prop, *Šablona* select, template chips and target row. `Settings`: `TemplatesRow`.
  Demo: two templates (*Push A*, *Legs A*); the demo upsert gives new rows an id.
- README: the feature and the table.

Tests: 27 new (445 in total): the library with a fake client (normalising, names, upsert/delete calls, errors),
the form (field, type, chips, numbers with and without history, the target), the list (default name, Enter,
focus, empty and taken names, failed save, Escape, no bookmark), Settings (list, confirm, cancel and delete focus,
failed delete, empty and error hints) and the app (save, save again in capitals, start from it, delete it; the
missing table). Mutation check: 13/13 killed (after adding tests for a case-only rename in the app and for a
template exercise picked from the list).

Verified (Node 22): `vitest run` 445/445, ESLint clean, `vite build` passes. Browser (`npm run demo` from the
worktree): saved the newest legs workout as *Legs B* with Enter (*Uloženo jako šablona „Legs B“*); *Nový trénink*
→ *Legs B (2 cviky)* set Legs and offered its two exercises; Squat showed *Šablona Legs B: 4×5 · 107,5 kg* above
*Minule* and *Návrh* in one box. At 375×812 the form with *Push A* and Settings' list with the delete confirmation
fit without horizontal scroll; the first screenshot showed the form fused with the overview mid-transition, which
was the opening animation, not a layout bug.

## 2026-11-30 (32nd run, interactive): the browser check, and its four fixes

The owner picked next step 1, which had waited since the 18th run because the demo server couldn't be started in
unattended runs. Checked in `npm run demo` in the browser pane at 1024 px and 375×812:

- Plate calculator: 100 kg → 2 plates a side over the 20 kg bar; 83 kg → the 82,5 kg load and *o 0,5 kg méně*;
  15 and 0,5 kg → *Lehčí než prázdná osa*; 20 kg → *Jen prázdná osa*; the sleeve drawing fits the form and the sheet
  at 375 px. Leg Press counts only the plates; the loading select (Osa / Stroj / Jeden konec / Nezobrazovat) changes
  the result at once and is saved per exercise (setting it back to the default removes the entry).
- Delete confirmation: the row opens in the card with focus on *Zrušit*, Escape closes it and gives the focus back to
  the trash button, *Smazat* deletes; 44 px buttons on a phone, no horizontal scroll.
- Rep range per exercise: *4–6* turns *4×7 · 87,5 kg* into *4×4 · 90 kg (horní hranice 4–6 → přidej váhu)* and is
  saved; *Obecný* removes it again.

Found and fixed:
1. Heavy loads listed every plate (*25 + 25 + 25 + 25 + 15 kg*, 20 plates for 1000 kg), and on a phone the line
   broke between *15* and *kg*. Plates are now counted (*4 × 25 + 15 kg*, `groupPlates` in `plates.js`), and every
   number keeps its unit with a non-breaking space (*(osa 20 kg)* wraps as one).
2. *Jeden konec* (landmine) said *váha stroje se nepočítá*; it's a bar, so it now says *osa se nepočítá*.
3. After a delete the keyboard focus fell to the page (`<body>`). It now goes to the next workout's trash button, or
   the previous one's when the last card was deleted, or the empty-list text.
4. The edit and delete buttons were named by the ISO date (*Smazat trénink 2026-11-26*); they now use the Czech date
   (*Smazat trénink čt 26. 11. 2026*).

Not a bug: the white buttons in this browser came from a saved accent (*Monochromatická*).

Tests: 3 new and 4 changed (418 in total): `groupPlates`, the grouped machine text, the landmine text, the Czech
labels, focus after deleting the first, the last and the only workout. Mutation check: 6/6 killed.

Verified (Node 22): `vitest run` 418/418, ESLint clean, `vite build` passes. Browser at 375×812 after the fixes:
*Na každou stranu: 4 × 25 + 15 kg (osa 20 kg).* with *(osa 20 kg).* on the second line, *Na jeden konec: 10 × 25 kg
(osa se nepočítá).*, deleting the first workout focused *Smazat trénink st 25. 11. 2026*; no console errors.

## 2026-11-30 (31st run, interactive): removing the leftover experiments

The owner chose next step 4 (which needed their OK) from a list of options.

Removed: `app.js` (an Express "Hello World" with an unused Ajv schema), `abl category/createAbl.js`,
`controllers/category.js`, `dao/storage/category-dao.js` (empty stubs), `db.sqlite` (an SQLite file with an empty
`users` table) and `users.json` (`[]`), plus the `ajv` dependency, which only `app.js` used. Nothing referenced them:
the server is `server.js`, the app is `my-react-app/`, and no workflow, test or doc pointed at them except the README
limitation that listed them, which is gone too.

Verified (Node 22): `node --test test/server.test.js` 12/12 in the worktree, and again after a clean `npm ci` from
the new lockfile in an empty folder (no `ajv` installed). The frontend is unchanged.

## 2026-11-30 (30th run, interactive): remembering name choices on import

The owner picked this after the name matching was merged. Without it, every new export from Strong or Hevy asked
the same questions again (*Hip Thrust (Barbell)*, a pushdown with a straight bar, …).

Acceptance criteria:
- After a successful import, every name choice in its preview is remembered, *Nový cvik* included, under the
  imported name (any case). A failed import remembers nothing.
- The next preview fills a name from memory before the app's guess; a remembered target that is no longer a known
  name is ignored (guessed again). The hint says how many choices came from memory (*3 z 4 voleb jsou z minulého
  importu*).
- Settings shows how many names are remembered with *Zapomenout*, which clears them.
- Stored with the other settings (`importNames` in localStorage), sanitised like the per-exercise maps: string
  targets only, at most 200 names, the newest kept.

Done:
- `preferences.js`: `importNames` default, `sanitizeImportNames`, `withImportNames` (new choices first),
  `rememberedImportName`; sanitised on load.
- Settings: `ImportRow` takes `remembered`, `onRemember`, `onForget`; `NameMapping` hint; the remembered line.
- README: the feature and its limit (per browser, 200 names).

Tests: 8 new (415 in total): sanitising, adding and replacing, the cap dropping the oldest, the storage round trip;
in Settings remembering after an import, nothing after a failed one, memory beating the guess (also for
*Nový cvik*), a target that's gone, and forgetting. Mutation check on the new code: 7/7 killed.

Verified (Node 22): `vitest run` 415/415, ESLint clean, `vite build` passes. Browser (`npm run demo` from the
worktree): imported a Strong file choosing *Hip Thrust (Barbell)* → *Romanian Deadlift* and keeping the straight-bar
pushdown new; localStorage then held the three choices and Settings said *3 zapamatované názvy cviků z importů*.
After a reload a newer file with one more exercise previewed *3 z 4 voleb jsou z minulého importu* with those
choices and *Squat (Barbell)* guessed as before; *Zapomenout* emptied the stored map. No console errors apart from
the worktree's font 403s.

## 2026-11-30 (29th run, interactive): matching exercise names on import

The owner picked this after the Strong and Hevy import was merged. Imported names such as *Barbell Bench Press* or
*Squat (Barbell)* didn't match the app's *Bench Press (Barbell)* or *Squat (Barbell Back)*, so imported history
started new exercises: no *Minule*, no overload suggestion, separate records and 1RM lines.

Acceptance criteria:
- Every imported name the app doesn't know as it is (case aside), from the owner's workouts or the built-in list,
  is listed once in the preview with a select: *Nový cvik (ponechat název)* or any known name.
- The select starts at the one known name that clearly fits: same words in any order (brackets, hyphens, case,
  plurals, *Pullup* / *DB* / *OHP* / *RDL* written out), and the same equipment or none on one side; same
  equipment beats no equipment. Two fitting names, different equipment or extra words: no suggestion.
- The owner's own names come before the built-in ones. Two synonyms are listed explicitly: *Squat* is the back
  squat, *Bicep Curl* is the curl.
- What is saved, and which workouts count as already in the account, follows the choices; renamed entries that
  end up next to each other with the same reps and weight are joined. Switching Strong's unit keeps the choices.

Done:
- `src/lib/exerciseNames.js`: `nameKey`, `knownExerciseNames`, `matchExercise`, `namesToReview`,
  `renameExercises`.
- Settings: `NameMapping` (a fieldset *Názvy cviků: 3 spárováno, 2 nových* with one select per name), the import
  plan recomputed from the renamed workouts.
- README: the feature; the CSV limitation no longer says names are kept as exported, and says what matching can't do.

Tests: 27 new (407 in total): 17 Strong/Hevy names against the built-in list, non-matches (equipment, grip, unknown),
the bodyweight squat, the owner's names first, an exact name winning, ambiguity, the review list, renaming and
joining; in Settings the list and its choices, a rename turning a workout into a duplicate, the unit switch keeping
choices; the old preview test now expects *Bench Press* → *Bench Press (Barbell)*. Mutation check on
`exerciseNames.js`: 14/14 killed (after a test for an exact name next to a same-words one; a redundant guard for
names without words was removed).

Verified (Node 22): `vitest run` 407/407, ESLint clean, `vite build` passes. Browser (`npm run demo` from the
worktree): a Strong file with 8 exercises listed 5 (*Názvy cviků: 3 spárováno, 2 nových*: *Chest Dip* → *Dips
(Chest)*, *Squat (Barbell)* → *Squat (Barbell Back)*, *Pull Up* → *Pull-up*; *Hip Thrust (Barbell)* and *Triceps
Pushdown (Cable - Straight Bar)* new); the three exact names weren't listed. At 375×812 each name sits above its
select, no horizontal scroll; after the import the workout lists the matched names. No console errors apart from
the worktree's font 403s.

## 2026-11-30 (28th run, interactive): import from Strong and Hevy

The owner picked next step 5 from the previous run's proposal. People who move to this app usually come from
Strong or Hevy (Hevy itself imports Strong's CSV), so the import now reads both exports.

Neither app documents its CSV. The columns, set types and date styles follow the parsers and test files of the
open-source openweight converter (Strong: `Date, Workout Name, Exercise Name, Set Order, Weight, Reps, …`, weight
unit not in the file; Hevy: `title, start_time, exercise_title, set_index, set_type, weight_kg` or `weight_lbs`,
`reps, …`, dates like *30 Jun 2025, 19:56*). No real export file was available, so the tests use files written in
that shape.

Acceptance criteria:
- A Strong or Hevy CSV is recognised by its header; the app's own export still works as before.
- Rows with the same start and workout name are one workout. Each exercise's sets are kept in file order, and
  consecutive sets with the same reps and weight become one *sets × reps × weight* entry, so volume is exact.
- Warm-ups (Strong `W` / *Warm Up*, Hevy `warmup`), sets without reps, Strong's *Rest Timer* rows and negative
  (assisted) weights are left out and counted in the preview; a workout left empty is skipped and counted too.
- The type is guessed from the name (English and Czech words for push, pull, legs, full body, core); otherwise
  Other with the name in the note.
- Strong's preview asks kg or lb (default: the unit in Settings) and re-reads the file on a change; Hevy uses the
  unit of its weight column. Pounds become kg rounded to 0.01, like typing them in imperial mode.
- A row with an unreadable date, weight or reps, or without an exercise name, stops the import with its line.
- The size limit is 5 MB (one row per set makes these files bigger).

Done:
- `src/lib/foreignImport.js`: `detectForeignFormat`, `parseWorkoutDate`, `workoutTypeFromName`,
  `foreignToWorkouts`. `csvToWorkouts(text, { weightUnit })` now returns `format` and `skipped`, and the limits and
  sorting are shared by every format.
- Settings: the hint names the source (*strong.csv (Strong): 120 tréninků*), a *Vynechá se: …* line, the kg / lb
  choice for Strong.
- README: the feature and its limits (only reps and weight are kept, names stay as exported, not tried with a real
  export).

Tests: 17 new (380 in total): detection, dates (incl. impossible and ambiguous ones), type guessing, a Strong file
with warm-up, rest timer, plank, assisted and cardio rows, pounds, Strong's *Set Type* column, line errors, Hevy
with a superset and every set type, a pounds export, both weight columns, two workouts on one day; in Settings
the unit default from Settings, switching to kg, and a Hevy file without the unit question. Mutation check on
`foreignImport.js`: 13/15 killed; the two survivors are equivalent (an unknown month is also refused by the date
check, which made its own guard redundant, so the guard was removed; `\b` before *push* changes no real name).

Verified (Node 22): `vitest run` 380/380, ESLint clean, `vite build` passes. Browser (`npm run demo` from the
worktree in the browser pane): a Strong file with a warm-up, a rest timer row, a plank and a cardio-only workout
previewed *2 tréninky* and *Vynechá se: 1 zahřívací série, 2 série bez opakování (kardio, výdrž), 1 záznam pauzy,
1 trénink bez silových cviků*; with *lb* chosen the list showed *Push · Bench Press (Barbell) 2×6 · 83,9 kg* and
*Other · Barbell Row 1×8 · 61,2 kg* with the note *Upper A*. At 375×812 a Hevy file previewed *hevy_workouts.csv
(Hevy): 1 trénink* without the unit question, no horizontal scroll. The only console errors were 403s for the font
files, because the worktree's `node_modules` is a link outside Vite's allowed folder (a set-up artefact, not the app).

## 2026-11-28 (27th run): CSV import

The export had no way back: a file from *Stáhnout CSV*, a spreadsheet kept before the app, or a second account
could not be brought in. Every next step left was a browser check, an owner decision or the live database, so this
run added the import. Workout trackers commonly offer one (Hevy imports Strong's CSV, several apps import both);
this one reads the app's own format first.

Acceptance criteria:
- Settings → Účet has *Nahrát CSV*. The file is read in the browser; nothing is saved before the owner confirms a
  preview that says how many workouts the file has and how many are already in the account.
- The app's own export reads back exactly (quotes, commas and line breaks in notes, the apostrophe the export puts
  before formula-like cells), also after Czech Excel saved it with semicolons and decimal commas.
- All or nothing: any wrong row (date, type, sets, reps, weight, missing name, unclosed quote, missing columns)
  imports nothing and the errors name the line; more than 5 are counted. Files over 1 MB or with more than 2000
  workouts are refused.
- Workouts already in the account (same date, type and exercises in order; the note doesn't count) are skipped,
  also when repeated in the file, so importing the same file twice adds nothing.
- The new workouts are saved in one insert and appear in the list in date order.

Done:
- `src/lib/csvImport.js`: an RFC 4180 parser with line numbers, delimiter detection from the header, `csvToWorkouts`
  (columns found by name in any order; consecutive rows with the same date, type and note are one workout),
  `workoutSignature` / `planImport` for the duplicates, `formatImportErrors`.
- `Settings` `ImportRow` (idle, reading, preview, saving, done, error), an upload icon, `.alert-success`.
  `App.handleImport` inserts the rows with new exercise ids; the demo client's insert now takes an array, like
  PostgREST.
- README: the feature, its limits (own format only, merging of identical neighbours, no undo) and the owner's decision
  to keep English workout types (old next step 5).

Tests: 27 new (363 in total): the parser (quotes, CRLF/LF, BOM, unclosed quote with its line), the round trip of the
export, Czech Excel, column order, grouping, every kind of row error, the limits, duplicates, the Settings flow
(preview, confirm, cancel, nothing new, errors, 1 MB, failed save) and the whole app importing the same file twice.
Mutation check on `csvImport.js`: 10/10 mutants killed (the weight-boundary one only after its test used -0.5).

Verified (Node 22): `vitest run` 363/363, ESLint clean, `vite build` passes. Browser: starting the demo server was
declined, so the demo build was opened in Edge through Playwright with the files served from disk. At 1440×900
re-importing the app's own export said *24 tréninků, 24 už máš … Nic nového k importu*, a 3-row file previewed
*2 tréninky* with a filled *Importovat 2 tréninky*, the import showed *Importováno: 2 tréninky.* and the workout in the
list; a semicolon file with a Czech date and *cardio* listed both lines. Same at 375×812, no horizontal scroll, no
console errors.

## 2026-11-24 (26th run, interactive): the rest of the UI review

Next step 5, which the owner asked for right after the 25th run.

Done:
- Tokens for what was off the scale: `--fs-2xs` (11 px, only for dense labels: chart axis, week labels, tab bar)
  and `--radius-xs` (6 px: the 1RM delta badge, the adherence bars and their buttons, the Settings section icons).
  The brand mark uses `--radius-sm` and the + button `calc(var(--radius) + 4px)`. Only the plate drawing keeps its own
  2–3 px radii and 0.65rem labels, since it is drawn to scale.
- 1RM chart: a 40 px axis gutter with the highest value at the top and the lowest at the bottom (one label in the
  middle for a flat series), dashed guide lines, Czech decimal comma; the caption says *osa v kg* instead of
  repeating the range, and uses the right plural (*3 tréninky*, *8 tréninků*).
- 3 new tests (336 in total) for the axis labels, the comma, the gutter and the plural.

Verified (Node 22): `vitest run` 336/336, ESLint clean, `vite build` passes. Browser (`fitness-demo`): at 1440×900
the axis reads *105* / *84* at 11 px in the faint text colour (5.5:1 on the card), the delta badge has a 6 px radius;
at 375×812 under *Tréninky → Pokrok* the labels fit beside the line.

Left for the owner: whether the workout types stay English (*Push*, *Pull*, *Legs*) next to Czech *Volno*.

## 2026-11-24 (25th run, interactive): fixes from the UI/UX review

The owner asked for a review of the app against the UI guidelines in the daily task, then said to fix the top three
findings. The review (demo at 1440×900 and 375×812, plus the CSS) found contrast, focus, reduced motion and the
tokens fine, and these three problems:

1. The adherence chart's numbers were only in `title` tooltips and screen reader text, so on a phone a bar was just
   a height. Now every day and week is a button (`aria-pressed`); the line under the chart shows the tapped one
   (*Týden od 9. 11.: 3 z 5*), or today's day by default; tapping it again goes back.
2. On the mobile overview, *Dnes* only said "start with +" above an empty screen, while two filled purple buttons
   (*Spustit 1:30* and +) competed. Before anything is logged, *Dnes* now lists last time's exercises of today's
   type (*Minule (čt 19. 11.)*) with a full-width *Začít Pull* that opens the form like +; a rest day gets
   *Zapsat trénink*. The idle *Spustit* is secondary until something is logged today (`RestTimerPanel primary`).
3. The desktop dashboard was fixed to one screen with scroll areas inside the cards: at 1440×900 half of the
   weekly plan was hidden and the mouse wheel scrolled a card, not the page. The one-screen mode and `.panel-scroll`
   are gone, the page scrolls, columns align to the top, and `WorkoutList` takes `pageSize` (10 in the app;
   *Zobrazit další (10 z 14)*), reset by a new filter.

Tests: 7 new (333 in total): tapping days and weeks, the start button with and without a previous workout, the
rest day, hidden once something is logged, the timer's secondary state, the mobile app flow on a Friday, and paging.

Verified (Node 22): `vitest run` 333/333, ESLint clean, `vite build` passes. Browser (`fitness-demo`): 1440×900 has
no element with its own scroll area, 10 workout cards and *Zobrazit další*; clicking the 9. 11. bar shows
*Týden od 9. 11.: 3 z 5* with an outline; at 375 px *Začít Pull* spans the card under *Minule (čt 19. 11.)* and opens
the form as Pull with last time's exercises; tapping the 2. 11. bar on *Plán* shows *3 z 3*. No console errors on a
fresh load.

Not changed (lower in the review): font sizes and radii off the scale (11 px labels, 6/8/18 px radii), English type
names next to *Volno*, and the 1RM chart without axis labels.

## 2026-11-24 (24th run): plan history for past weeks' adherence

Next step 3 (step 1 needs the demo server, whose start was declined again; step 2 is a schema decision for the
owner). The 8-week adherence bars measured every past week by today's plan, so changing the plan rewrote the past:
switching from three to five days a week turned eight full bars into 3/5 and reset the streak.

Acceptance criteria:
- Saving the plan also files it as this week's plan (`weekly_plan_history`, one row per user and Monday, local
  time); the last plan saved in a week is the one that week is measured by.
- Each past week uses the newest plan saved in that week or before; weeks older than the history use the oldest
  plan; no history means the current plan. The current week always uses the plan on screen.
- A past week whose plan had only rest days shows an empty outline (*bez plánovaných tréninků*) and neither counts
  nor breaks the streak.
- Without the new table (migration not run) the plan still loads and saves, and the chart works as before; the
  note under the chart says which way weeks are measured.

Done:
- `supabase/migrations/20261124000000_weekly_plan_history.sql`: table, `isodow = 1` check, the same three RLS
  policies as `weekly_plans`, and a backfill of every saved plan into the week it was last saved in.
- `src/lib/planHistory.js`: `historyFromRows` (sorted, bad dates dropped, days normalized), `planForWeek`.
- `weeklyPlanStore`: `HISTORY_TABLE`, `historyWeekOf`, `loadPlanHistory`; `saveWeeklyPlan` upserts the history row
  after the plan (`onConflict: "user_id,week_start"`); a failed history write goes to `onHistoryError` instead of
  failing a save that already succeeded.
- `weeklyAdherence(..., { history })` builds the planned counts per week; `completedWeekStreak` skips rest weeks.
- `PlanAdherence` takes `history`, `.is-unplanned` bars, a note that depends on whether there is a history. `App`
  loads the history beside the plan (a failure is only a console warning) and clears it on logout.
- Demo client: composite `onConflict` keys; the demo history has a three-day plan until two weeks ago, then the
  five-day one, so the demo chart shows the switch.
- 18 new tests (326 in total): 11 for history parsing, plan lookup, the store (row, order of writes, error paths,
  demo round trip), 3 adherence (per-week plans, current week, rest week in the streak), 2 component, 2 App (the
  history row is written on a plan change; without the table the plan still saves and both warnings are logged).

Verified (Node 22): `vitest run` 326/326, ESLint clean, `vite build` passes. Mutations, 8 of 8 caught (no oldest
plan for earlier weeks, current week from the history, rest week breaks the streak, history error fails the
save, wrong week key, history not passed to the chart, history not sorted, no unplanned class).

Not verified: the migration against a real Supabase project (not applied to the live project yet; it needs the
owner); the chart in a browser (demo start declined), which joins next step 1.

## 2026-11-20 (23rd run, interactive): keep the screen on only during a workout

Next step 2 (the owner said to continue the plan). "Keep screen on" was all or nothing: on, it held the screen
whenever the app was open, e.g. while browsing history at home, which costs battery; off, the phone locked between
sets.

Acceptance criteria:
- *Nechat obrazovku zapnutou* has *Vyp.* / *Při tréninku* / *Vždy*. A stored `on` stays *Vždy*; the default stays off.
- *Při tréninku*: the lock is held while the workout form is open or a rest is running or has just ended, and for
  5 minutes after that (a set between rests); saving the workout ends it without the 5 minutes, once the rest
  started by the last exercise is over. The lock is never dropped and taken again between a rest and the grace period.
- The hint says it waits for a workout, or that the screen is being kept on.

Done:
- `src/lib/workoutSession.js`: `useWorkoutInProgress(busy)` → `{ active, finish }`, `WORKOUT_GRACE_MS`. The
  busy-to-idle switch is handled while rendering (React's "adjust state when a prop changes" pattern), so `active`
  has no false gap; a timeout ends the grace period.
- `App`: busy = form open (`view !== "dashboard"`) or `restTimer.running || restTimer.finished`; `workout.finish()`
  after a successful save; `useWakeLock(keepAwake === "on" || (keepAwake === "workout" && workout.active))`.
- `keepAwake` options `off` / `workout` / `on`; Settings labels and a `waiting` hint.
- 18 new tests (308 in total): 7 for the hook (grace period without a gap, a new rest within the grace period,
  save with and without a running rest, the next workout after a save, finish during the grace period), 2 Settings,
  1 preference, 3 App with a fake `navigator.wakeLock` (held from opening the form until the saved workout's rest is
  stopped, kept after closing without saving and requested once only, nothing with *Vyp.*); the old Settings test
  now picks *Vždy*.

Verified (Node 22): `vitest run` 308/308, ESLint clean, `vite build` passes. Mutations, 6 of 6 caught (no grace
period, grace after a save, `finished` never reset, form not counted, no `finish()` on save, a gap in the render).
Browser (`fitness-demo`, the pane was hidden, so a stand-in `wakeLock` and `visibilityState`): with *Při tréninku*,
starting a rest took the lock and stopping it kept it (hint *Zapnuto…*); a new workout saved and its rest stopped
went back to the *waiting* hint. A screenshot at 375 px shows the three choices fit, and also the rest notification
row from the 22nd run.

Not verified: a real lock on a phone; the 5-minute timeout in a real browser (covered by fake timers).

## 2026-11-20 (22nd run): rest timer notification in the background

Next step 2 from the list (step 4, per-exercise rep ranges, was done in parallel as the 21st run). The beep and *Pauza skončila* are easy to miss when the lifter switched to music or
a chat between sets, which is exactly when the rest ends.

Acceptance criteria:
- Settings → Trénink has *Upozornit na konec pauzy* (off by default). Switching it on asks for permission from
  that click; the hint says whether it works, is blocked (also while off), still needs an answer (with a
  *Povolit oznámení* button) or isn't supported (row disabled).
- A rest that ends while the page is hidden shows *Pauza skončila / Čas na další sérii.*; on screen, none.
- Coming back to the app or starting / dismissing the next rest closes it.
- Works on Android Chrome (needs a service worker) and desktop browsers; never throws where APIs are missing.

Done:
- `src/lib/restNotification.js`: `permissionOf`, `requestPermission` (promise and old callback form),
  `restWorker` (reuse or register `rest-sw.js`), `showRestDoneNotification` (worker first, page notification as
  the fallback), `closeRestNotifications`, and the `useRestNotifications(enabled)` hook (status + `enable()`,
  re-reads the permission on return to the page).
- `public/rest-sw.js`: no caching or fetch handler; `notificationclick` focuses the app or opens it.
- `useRestTimer`: a one-off timeout for the end besides the 250 ms interval (Chrome's intensive throttling slows
  repeating timers in long-hidden tabs to once a minute); a `done` flag keeps the signal to one.
- `restNotify` preference; `ChoiceRow` takes an optional `action` under the choices (`.setting-control-stack`).
- 27 new tests (290 in total): 18 for the module and hook, 2 for the end timeout, 5 Settings, 2 App (on: shown
  once in the background; off: none), 1 changed preference round trip.

Verified (Node 22): `vitest run` 290/290 (297/297 after merging main with #55), ESLint clean, `vite build` passes (copies `rest-sw.js` to `dist/`).
Mutations, 5 of 5 caught (no end timeout, shown while visible, shown with the setting off, no permission
request from Settings, not closed on return). Browser (demo, own worktree): the pane reports `denied`, and the
row says it's blocked; with a stand-in `Notification` the *ask* state shows a full-width *Povolit oznámení* at
375 px, and a 1:00 rest run past its end with the page marked hidden showed one notification (title, body,
tag) while the panel said *Pauza skončila*. `rest-sw.js` registered at `/`.

Not verified: a real system notification (the pane blocks them), Android Chrome's worker path, iOS.
Another scheduled session was editing the main clone (per-exercise rep ranges, PR #55) at the same time, so
this run worked in a separate git worktree and merged main in after #55 landed (conflicts only in docs, the
preferences header comment and the round-trip test).

## 2026-11-20 (21st run): rep range per exercise

Next step 4 from the list (step 1, the browser check, needs the demo server, and starting it was declined again).
One rep range for every exercise made the overload suggestion wrong for half of a workout: 6–10 is fine for a
bench press, but lateral raises are usually done for 12–15 and heavy squats for 4–6, so the app suggested adding
weight too early or too late.

Done:
- `preferences.js`: `exerciseRepRanges`, a map from exercise key (trimmed, lower case) to one of the allowed
  ranges. It shares one sanitizer with `plateLoading` (`sanitizeExerciseMap`: normalised keys up to 100
  characters, at most 200 entries). Unlike plate loading, a range equal to the general one is kept: it was
  chosen for this exercise and shouldn't move when the general range changes. `withExerciseRepRange(map, name, "")`
  removes it; `repRangeFor(name, map, general)` picks the one that applies.
- `WorkoutForm`: the suggestion uses the exercise's range, and a compact select *Rozsah pro tento cvik* under
  *Návrh* (first option *Obecný (6–10)*) changes it. Not shown for bodyweight entries (only +1 rep there) or
  without a change handler. App saves the choice in preferences.
- CSS: `.input-select.input-compact` (32 px, 44 px in the mobile layout).
- 7 new tests (270 in total): 3 for the preferences (sanitizer, set/remove, lookup), 3 form tests (own range
  wins, picker saves and goes back to *Obecný*, no picker without a handler or for bodyweight) and 1 App test
  (the choice lands in localStorage and is used the next time the form opens).

Verified (Node 22): `vitest run` 270/270, ESLint clean, `vite build` passes. Mutations, 2 of 2 caught (form
uses the general range, App doesn't pass the map). A third one (set "" instead of removing) is equivalent,
because the sanitizer drops it, so `withExerciseRepRange` was simplified to rely on that.

Not verified: the look in a real browser. The demo server start was declined in this unattended run. To check:
`npm run demo`, Nový trénink -> push -> Bench Press, change *Rozsah pro tento cvik*, at 375 px.

Note: another session was working in the main checkout (`feat/rest-notification`, rest timer notifications) at
the same time, so this run used a separate git worktree.

## 2026-11-19 (20th run): inline delete confirmation and error messages

Next step 4 from the list (step 1, the browser check, needs the demo server, and starting it was declined again).
`confirm()` and `alert()` block the page, can't be styled, look different in every browser, and some in-app
browsers suppress them, so a delete could go through without asking, or an error could be lost.

Done:
- `WorkoutList`: the trash button opens a row in the same card, *Smazat celý trénink? Nejde to vrátit.* with
  *Zrušit* (focused, the safe choice) and *Smazat*. Escape or *Zrušit* closes it and puts focus back on the
  trash button. Only one card asks at a time. While deleting, the card says *Mažu…* and its buttons are
  disabled. If `onDelete` rejects, the error stays in that card (`role="alert"`) and focus returns to the
  trash button; asking again clears it.
- `App`: `handleDeleteWorkout` no longer asks or alerts, it rethrows for the list. Loading errors go to
  `loadError`, shown above the list with *Zkusit znovu* (bumps `loadAttempt`, which re-runs the load effect).
  The empty text says *Tréninky se nenačetly.* instead of *Přidej první!*. A load answer that arrives after
  logout or a newer attempt is ignored (`cancelled` flag).
- CSS: `.btn-danger`, `.delete-confirm`, `.load-error`, 44 px buttons in the mobile layout.
- 10 new tests (263 in total): 7 for `WorkoutList` (ask/cancel/Escape/focus, one card at a time, busy state,
  failure, rejection without a message) and 3 App tests on the demo client (delete with cancel, failed delete
  then retry, failed load then *Zkusit znovu*). `confirm()` and `alert()` throw in these tests.

Verified (Node 22): `vitest run` 263/263, ESLint clean, `vite build` passes. Mutations, 4 of 4 caught (no
rethrow in App, trash deletes without asking, retry does nothing, no focus return).

Not verified: the look in a real browser (the confirm row on a narrow card, the danger button colours). The
`fitness-demo` start was declined in this unattended run. To check: `npm run demo`, delete a workout on desktop
and at 375 px.

## 2026-11-16 (19th run): plate calculator for machines and landmines

Next step 1 from the list. A leg press or hack squat has no bar to count, and a T-bar row is loaded on one end only,
so the barbell maths gave wrong answers (or no answer) for the most common plate-loaded exercises.

Done:
- `src/lib/plates.js`: `LOADINGS` (`barbell`, `machine`, `landmine`, `none`), `defaultLoading(name)` by name
  (landmine and machine names are checked before barbell, so *T-Bar Row (Barbell)* is a landmine),
  `loadingFor(name, overrides)` and `exerciseKey` (trimmed, lowercase). `loadBar` takes `sides` (1 or 2).
  Machines and landmines use a bar of 0: the logged weight is the plates, because sleds weigh differently.
- Preferences: `plateLoading`, a map from exercise key to loading. Sanitized: allowed values only, keys up to
  100 characters, at most 200 entries, and a choice equal to the default is dropped, so choosing the default
  again removes the entry (`withPlateLoading`).
- `PlateLoad`: *Na jeden konec: ...* for landmines, *(váha stroje se nepočítá)* for machines, and a select
  (*Naložení kotoučů*, visually hidden label) to change the loading for this exercise. *Nezobrazovat* keeps a
  short line with the select, so the calculator can be turned back on.
- `WorkoutForm` shows the calculator for exercises whose default or saved loading isn't `none`; App saves the
  choice in preferences.
- 28 new tests (253 in total): `loadBar` on one / two sides without a bar, `defaultLoading` for 14 names,
  overrides, the preference sanitizer (cap, key length, default dropped), 6 form tests (machine, custom T-bar
  row, picker, saved choices, no picker without a handler).

Verified (Node 26.13): `npx vitest run` 253/253, ESLint clean, `vite build` passes. Mutations, 4 of 4 caught
(sides ignored, overrides looked up without the key, no landmine detection, default choices kept).

CI: the first App test failed twice on this branch (never locally, also not on Node 22 with 2 workers): its
`renderApp` waited the default 1 s for the demo data, and that runner was about twice as slow as main's
(Settings tests 2.0 s vs 1.0 s; main's whole first test took 0.97 s). `renderApp` now waits up to 5 s.

Not verified: the look in a real browser. Starting `fitness-demo` was declined in this unattended run, so both
this and the 18th run's check are open. To check: `npm run demo`, Nový trénink -> legs -> *Leg Press* 180 kg,
switch the select to *Osa* and *Nezobrazovat*, reload (the choice should stay), at 375 px and in dark theme.

## 2026-11-13 (18th run): Plate calculator

Next step 1 from the list. Loading the bar is mental arithmetic every set ("100 kg is 40 a side, so 25 + 15"), and with an incomplete plate set the obvious answer is sometimes wrong. Strong and Hevy both have a plate calculator.

Done:
- New `src/lib/plates.js` (pure, tested):
  - `loadBar(target, { bar, plates })` returns the plates for one side (heaviest first), the loaded weight, what is missing and a status (`exact`, `under`, `belowBar`).
  - Not greedy: with only 15s and 10s, 20 a side is 10 + 10, but greedy takes a 15 and gets stuck. It's an unbounded-knapsack DP over the weight per side, counted in hundredths divided by the plates' gcd (1.25 kg stays exact; 1000 kg is a few thousand steps). Ties go to fewer plates, then heavier ones.
  - `BARS` (20 / 15 / 10 kg, 45 / 35 / 15 lb), `PLATES`, `DEFAULT_PLATES` (0.5 kg off by default), `isBarbellExercise(name)` by name (the exercise list has no equipment field).
  - Works in the display unit: plates are labelled in one unit, so 20 kg is not 44.09 lb on the bar.
- Preferences: `bar` (enum) and two list preferences, `platesMetric` / `platesImperial`, so switching units keeps both lists. `sanitizePreferences` got a `LIST_OPTIONS` table: only allowed values, no duplicates, canonical order; an empty list is valid (only the bar).
- Settings → Trénink: *Osa* (labels in the current unit) and *Dostupné kotouče* (checkbox chips in the segmented style, wrapping on narrow screens).
- Workout form: new `PlateLoad` component under sets/reps/weight for barbell exercises: *Kotouče: Na každou stranu: 25 + 15 kg (osa 20 kg).*, with a drawing of one sleeve (plate height by weight), or *přesně to nejde, naloženo 82,5 kg, o 0,5 kg méně*, or *Lehčí než prázdná osa*.
- 28 new tests (225 in total): 20 for `plates.js` (incl. two cases where greedy is wrong, float drift with 1.25 / 0.5, a 1000 kg timing check), 2 for the preferences, 3 for Settings, 3 for the form.

Verified (Node 26.13): `npm test` 225/225, `npm run lint` clean, `vite build` passes. Mutation check: with the DP turned off, 6 `plates.js` tests fail.

Not verified: the look in a real browser (the plate drawing, chip wrapping at phone width, dark theme). Starting the demo server didn't get approval in this unattended run. To check: `npm run demo`, Nastavení → Trénink (Osa, kotouče), then Nový trénink → *Bench Press (Barbell)*, weight 100 / 83 / 15, at 375 px.

## 2026-11-09: CI, workflow-guard checks the workflows

Why: workflow-guard 0.4.0 can now be used as a GitHub Action. With the pins from PR #32 the workflows have no findings left, so a check keeps them that way.

Done: `.github/workflows/workflow-guard.yml` runs `Gallileee/workflow-guard` on pushes to main and on PRs that change `.github/workflows/**`, with a read-only token. The action is pinned to the v0.4.0 commit (by `workflow-guard --fix` itself) with `# v0.4.0` in a comment, so Dependabot's `github-actions` entry updates it. Built on top of the `ci/pin-actions` branch (PR #32): on today's main the unpinned `@v7` actions would make the check fail.

Verified: `workflow-guard` locally reports 0 findings in all three workflow files; the new check runs on the PR itself.

## 2026-11-08: CI, actions pinned to commit SHAs

Why: after PR #31 (least-privilege token), [workflow-guard](https://github.com/Gallileee/workflow-guard) still reported four low WG001 findings: `actions/checkout@v7` and `actions/setup-node@v7` are tags, which can be moved to other code; a commit SHA can't.

Done: `workflow-guard --fix` pinned them in `frontend.yml` and `server.yml` to the commits the `v7` tags point to, keeping `# v7` in a comment, so the existing Dependabot `github-actions` entry keeps updating them. Only the four `uses:` lines changed.

Verified: `workflow-guard` reports 0 findings; CI runs on the PR.

## 2026-11-03 (17th run): Keep the screen on during a workout

Next step 1 from the list. Hevy has *Keep screen awake* in its settings: between sets the phone otherwise locks and the lifter has to unlock it to log the next set or watch the rest timer.

Done:
- New `src/lib/wakeLock.js`: a `useWakeLock(enabled)` hook over the Screen Wake Lock API, returning `unsupported | off | pending | active | error`.
  - The browser releases the lock when the tab is hidden, so it is requested again on `visibilitychange` once the page is visible.
  - Never holds or requests two locks at once (a guard for an in-flight request and a held sentinel).
  - Releases the lock when the setting goes off or the app unmounts; a request that resolves after that is released straight away.
  - Refusals (`NotAllowedError`, e.g. battery saver) become the `error` status instead of an alert.
  - The status is derived during render rather than set in the effect, which keeps the `react-hooks/set-state-in-effect` lint rule happy.
- New preference `keepAwake` (`off` / `on`, off by default because it costs battery), sanitized like the others.
- Settings → Trénink: a *Nechat obrazovku zapnutou* row (Vyp. / Zap.). Its hint follows the status; it's disabled with an explanation where the API is missing. Disabled segmented options are dimmed (CSS `:has()`).
- Fixed two App tests that only passed on push days: they chose Bench Press without picking the type, and the form now starts as today's planned type. They failed on main today (Tuesday); they now select *push* first, like `fillNewWorkout` does.
- 12 new tests (197 in total): 9 for the hook with a fake `navigator.wakeLock` and document, 3 for the Settings row; the preferences tests cover the new key.

Verified (Node 22.23): `npm test` 197/197, `npm run lint` clean, `vite build` passes. In the browser (`npm run demo`): the row is in Trénink, switching it on saves `keepAwake: "on"`, no console errors. The built-in preview browser refuses wake locks (`NotAllowedError: Wake Lock permission request denied`), so there the hint showed the error message as designed.

Not verified: the lock actually keeping a real phone awake. To check: open the deployed app on a phone, Nastavení → Trénink → *Zap.*, the hint should say *Obrazovka teď zůstane svítit*, then leave the phone idle past its auto-lock time.

Trade-off: the lock is held whenever the app is open with the setting on, not only during an "active workout", because the app has no workout-session state yet. Off by default for that reason.

## 2026-11-02 (16th run): CSV export of all workouts

Next step 1 from the list. Lifters expect to own their data: Strong and Hevy both export CSV from Settings, and an export is the first half of a later Strong / Hevy import.

Done:
- New `src/lib/csvExport.js` (pure, tested):
  - `workoutsToCsv()`: header `date,workout_type,exercise,sets,reps,weight_kg,note`, one row per exercise entry (the app has no per-set data), oldest first, undated workouts last. A workout without exercises keeps one row. Weight is always kg, as stored.
  - RFC 4180 quoting (comma, quote, line break), CRLF line endings.
  - CSV injection: text cells starting with `=`, `+`, `-`, `@`, tab or CR get a leading `'` (OWASP / Symfony CVE-2021-41270). Number columns are written as numbers and never prefixed.
  - `exportFileName()` (`workouts-2026-11-02.csv`, local date) and `csvBlob()` (UTF-8 with a BOM for Excel).
- Settings → Účet: an *Export tréninků* row with *Stáhnout CSV* (new `download` icon). The hint shows the count with Czech plurals; the button is disabled with no workouts. The file is built in the browser and saved through a temporary `blob:` link, so nothing is sent anywhere.
- App passes `workouts` to Settings.
- 13 new tests (185 in total): 11 for `csvExport.js`, 2 for Settings (disabled state; the click downloads a dated file with the expected rows and releases the blob URL).

Verified (Node 22.23): `npm test` 185/185, `npm run lint` clean, `vite build` passes.

Not verified: the download in a real browser. Starting the demo server was declined in this unattended run, so the button was only exercised in jsdom. To check: `npm run demo`, Nastavení → Účet → *Stáhnout CSV*, open the file in Google Sheets / LibreOffice.

Trade-off: comma separator (the RFC and what Google Sheets, LibreOffice and other trackers expect) rather than the semicolon Czech Excel uses by default.

## 2026-11-02 (15th run): Workout form fits an iPhone

Reported by the owner with a screenshot from an iPhone 15 Pro Max (430 px wide): in the workout form the sets / reps / weight numbers weren't visible, the date stuck out of its box, and the fields had different heights.

Causes and fixes (CSS, plus one class in `WorkoutForm.jsx`):
- **Steppers:** the 2 + 1 layout (Série + Opakování, then Váha full width) only started below 380 px, so a 430 px phone got three columns, leaving a few pixels for the number between − and +. It now applies to the whole mobile layout and to any screen up to 560 px. Number fields at 430 px: 92 / 92 / 288 px.
- **Date:** iOS Safari's native date input ignores `width: 100%` and centres its text. It now has `appearance: none`, a fixed height and left-aligned text, so it's as wide and as tall (46 px) as the type select.
- **Height:** smaller paddings and gaps in the phone form, and a shorter note field.
- **Footer:** one row on phones (rest timer and *Uložit*, half each) instead of two. *Zrušit* is hidden there, because the × in the header does the same. +30 s is hidden in that half-width pill; it's on the overview's big timer. The footer went from 129 to 71 px.

Verified in the browser (`npm run demo`, Chromium with emulated sizes):
- 430×932: *Přidat cvik* is on screen with 80 px to spare.
- 393×852: it just fits.
- 375×667: number fields 65 / 65 / 233 px, no horizontal overflow.
- Running timer: clock and × left, *Uložit* right, nothing overlapping.
- `npm test` 171/171, `npm run lint` clean, `vite build` passes.

Not verified: real iOS Safari. Its date control can only be checked on the phone itself.

## 2026-11-02 (14th run): Gym mode on the phone; no separate "Dnes" button

Requested by the owner:
- Remove the *Dnes: Push* button.
- Remove the weekly plan from the mobile overview.
- The mobile overview should show only what matters in the gym between sets.

Done:
- **No *Dnes: Push* button** (desktop top bar and mobile card). Its job moved into **Nový trénink / +**: a new workout now starts as today's, with today's date and, on a training day, the planned type and *Dnešní cviky*. So nothing was lost, and there's one less button.
- **Mobile *Přehled* = gym mode**, two cards only:
  - **Pauza**: a big clock (up to 5.5 rem). Idle: *Spustit 1:30* (the default length, 64 px) plus 1:00 / 2:00 / 3:00 (52 px). Running: +30 s and *Zastavit* (60 px). Done: *Pauza skončila* → *Jdu na sérii*. The app bar doesn't show a second timer on this page.
  - **Dnes**: today's planned type and the exercises logged today (e.g. *Bench Press 4×6 · 87,5 kg*), with *Upravit*.
- **Summary, 1RM chart and records** moved from the mobile overview to **Tréninky → Pokrok**, a *Seznam / Pokrok* switch at the top. The weekly plan stays on *Plán*. Desktop is unchanged apart from the removed button.
- Removed the now-unused `exercisesLabel` helper and the old Today card CSS.
- Tests:
  - Updated the app tests for the prefilled form: they clear the date and pick the type themselves.
  - New: + / Nový trénink starts today's workout; the mobile overview shows only the timer and *Dnes*, the timer starts and stops, and *Pokrok* has the summary, 1RM and records; `TodayCard` and `RestTimerPanel` component tests.
  - 171 in total.

The owner's screenshots differed between Vercel and my browser, but not because of a bug. Both run the same code. The demo account hadn't logged today's push yet (the real account had), and my test browser still had rose + fantasy saved from earlier tests. I reset my test browser's preferences before checking this change.

Verified (Node 22.23): `npm test` 171/171, `npm run lint` clean, `vite build` passes. In the browser (`npm run demo`):
- Mobile 375×812: the overview fits one screen with no overflow.
- + prefilled 02.11.2026, Push and the three exercises from 27 Oct; after saving, *Dnes* listed *Bench Press 4×6 · 87,5 kg* and the big timer ran.
- *Pokrok* shows the summary, 1RM and records.
- Desktop 1366×768: the top bar is the timer and *Nový trénink* only, and the dashboard still fits one screen.
- No console errors.

## 2026-11-02 (13th run): Weekly plan before personal records

Requested by the owner: the plan matters more than the records, so it should come first.
- Desktop: the side card's tabs are now *Týdenní plán* (first, open by default) and *Osobní rekordy*.
- Mobile overview: a *Týdenní plán* card right after the summary, above the 1RM chart, recent workouts and records. It shows this week, the last 8 weeks and the streak, and *Upravit* opens the Plan tab for editing.
- CSS: when the adherence block stands alone (the mobile card), it has no divider below it.
- 1 new test (163 in total): the plan tab is first and selected.

Verified: `npm test` 163/163, `npm run lint` clean. In the browser:
- 1366×768: the plan tab is selected and the dashboard still fits one screen.
- Mobile: the card order is Dnes, Souhrn, Týdenní plán, 1RM, Poslední tréninky, Osobní rekordy; no overflow; *Upravit* opens the Plan tab.

## 2026-11-02 (12th run): Settings redesign, more colours, game-style fonts

Requested by the owner: a nicer Settings page (the cards had different heights), more colours, and font styles inspired by games for more personality.

Research ([setproduct](https://setproduct.com/blog/settings-ui-design), [Cieden](https://cieden.com/book/atoms/toggle-switch/how-to-design-a-toggle-list), [Hevy settings](https://www.hevyapp.com/features/workout-settings/)):
- Group settings into labelled sections.
- Use segmented controls for 2–5 exclusive choices.
- Touch targets of at least 44 px.
- Labels that make sense on their own.
- Hevy also puts the default rest timer, a plate calculator and "keep screen on" in its workout settings.

Done:
- **Settings layout:**
  - Three sections with icons: *Vzhled* (left on wide screens), *Trénink* and *Účet* (right).
  - Every row has the same structure (title and hint on the left, control on the right) and the same height (96 px). Colours and fonts are full-width rows.
  - On phones the controls go under the text and are at least 44 px tall.
- **10 accent colours** (was 4): purple, blue, cyan, emerald, lime, amber, orange, rose, fuchsia, and black & white (`mono`). Each defines the full token set; white text only on the colours dark enough for it.
- **7 font styles** (`preferences.font`, `src/lib/fonts.js`): Výchozí, Arkáda (Press Start 2P), Terminál (VT323), Sci-fi (Audiowide), Fantasy (Cinzel), Komiks (Bangers), Taktické (Black Ops One).
  - All are OFL fonts that include Czech letters (latin-ext). They are bundled from Fontsource, so nothing is requested from Google Fonts, and each one is downloaded only when it is selected or Settings shows its preview.
  - Only headings and numbers use the style (brand, page and card titles, KPI values, 1RM, adherence, timer, workout dates). Body text and small uppercase labels stay in the readable UI font.
  - `font-size-adjust: cap-height …` makes the very different fonts about the same visual size.
  - Font cards show a live preview ("4×8 · 90") in their own font.
  - The UI doesn't use game names (trademarks); styles are named by genre.
- Fixed while testing:
  - The default preview card inherited the active style's font, because `--font-display: inherit` on a custom property inherits the parent's value.
  - The tiny uppercase section labels were unreadable in the pixel font, so they no longer use the display font.
  - Komiks looked smaller than the rest, which the switch from x-height to cap-height fixed.
- 8 new tests (162 in total): Settings sections, colours, fonts, training choices, account; font themes match the preferences; loading never throws; the whole app picks up the font and colour from Settings.

Verified (Node 22.23): `npm test` 162/162, `npm run lint` clean, `vite build` passes (fonts are separate chunks), and `npm audit --omit=dev` shows 0. In the browser (`npm run demo`):
- Desktop 1366×900: all non-wide rows are 96 px.
- 1366×768: the dashboard still fits one screen and the top bar stays one row with every font style.
- Mobile 375×812: no overflow, every choice at least 44 px.
- Tried arcade + lime, fantasy + rose, tactical + rose.

## 2026-11-02 (11th run): Rest timer in the top bar; email and logout only in Settings

Requested by the owner:
- The desktop top bar no longer shows the account email or a logout button. Both are in Settings (*Účet*: "Přihlášen jako …" and *Odhlásit se*).
- In their place the rest timer is always in the top bar: *Pauza 1:30* to start one while idle, the countdown with +30 s and stop while running, and *Pauza skončila* at the end.
- Removed the CSS that only existed to hide the email when space was short. The brand name no longer needs hiding either.
- Vibration is skipped before the user has interacted with the page. Chrome blocks it then and logs an error, which showed up during browser testing with scripted clicks.
- 2 new tests (154 in total): the top bar has the timer and no email or logout (which are in Settings), and no vibration without user activation.

Verified (Node 22.23): `npm test` 154/154, `npm run lint` clean. In the browser (`npm run demo`):
- With *Dnes: Push* also showing, the top bar is one row at 900, 1100 and 2560 px, idle and running.
- At 2560 px it still lines up with the cards (560 / 2000).
- +30 s shows from 1100 px up.

## 2026-11-02 (10th run): ESLint 10 and Vite 8

Replaces Dependabot's separate major-version PRs #19 (eslint), #20 (@eslint/js) and #21 (vite). Those failed CI on their own, because these packages have to move together: Vite 8 needs `@vitejs/plugin-react` 6, and ESLint 10 needs `@eslint/js` 10.

Done:
- Upgraded together:
  - `vite` 7.3.7 → 8.3.5 and `@vitejs/plugin-react` 5 → 6 (Vite 8 only).
  - `vitest` 5.0 → 5.1.
  - `eslint` 9 → 10.14 and `@eslint/js` 9 → 10.0.1.
  - `globals` 16 → 17.
- Read both migration guides first:
  - Vite 8 switches to Rolldown and Oxc and raises the default browser targets. The config uses none of the removed options (`rollupOptions`, `esbuild`, alias `customResolver`).
  - ESLint 10 adds three rules to `recommended`, and it now counts JSX (`<Card />`) as using a variable.
- No code changes were needed: lint (incl. the new recommended rules), all tests and the build passed straight away.
- `no-unused-vars`: dropped the `^[A-Z_]` exemption. It existed so that components used only in JSX weren't reported as unused, which ESLint 10 now handles itself. Unused components and constants are now reported, which I checked with a deliberately unused import (reported) and the same import used in JSX (not reported).
- README: Node requirement 20.19+ / 22.13+ (ESLint 10 needs 22.13 on Node 22), and the browser targets.

Bundle size, compared like for like (both on main's current dependencies, measured in a clean worktree):
- Vite 7: 495.3 kB (gzip 144.9 kB).
- Vite 8: 483.5 kB (gzip 139.7 kB), so 5 kB smaller gzipped.
- The bundle had grown before this change, because of the Supabase 2.99 → 2.118 update in #18.

Verified (Node 22.23, npm 11): `npm test` 152/152, `npm run lint` clean, `vite build` passes (154 ms, was ~1.2 s). `npm audit` shows the same 6 moderate `minimatch` advisories inside ESLint and nothing new. `npm run demo` runs on Vite 8.3.5, and I went through the main flow there:
- *Dnes: Push* → chip → Minule + Návrh → *Přidat cvik*.
- The rest timer started.
- Saving added a workout (24 → 25).
- A plan change showed *Plán uložen.* and adherence updated.
- No console errors and no Vite warnings.

## 2026-11-02 (9th run): Dependabot

Done:
- `.github/dependabot.yml`, version updates for three ecosystems:
  - **Frontend npm** (`/my-react-app`): weekly on Monday 06:00 Europe/Prague. Minor and patch updates are grouped into `frontend-dev-tools` and `frontend-runtime`; at most 5 open PRs; commit prefix `deps(frontend)`.
  - **Server npm** (`/`): weekly; minor and patch updates in one `server` group; at most 3 open PRs; prefix `deps(server)`.
  - **GitHub Actions** (`/`): monthly; all in one group; prefix `deps(ci)`.
  - Major versions are not grouped, so each comes as its own PR.
  - No custom labels: the repo doesn't have them, and Dependabot reports an error on every PR for a missing label. It adds its default `dependencies` label itself.
- README: a Dependabot paragraph in *Dependency audit*.

Verified:
- The file validates against the SchemaStore Dependabot schema (`dependabot-2.0.json`), checked with ajv + js-yaml from the repo's own `node_modules`.
- A deliberately invalid `interval` was rejected by the same check, so the validation really runs.

Not verified: Dependabot actually running. It starts only after this is merged to `main`; the first PRs should appear the following Monday.

Repository settings, not changed (they need the owner's go-ahead):
- **Dependabot alerts** are off (`GET /repos/…/vulnerability-alerts` → 404).
- **Dependabot security updates** are off (`automated-security-fixes` → `enabled: false`).

With these on, GitHub would also flag new vulnerabilities and open fix PRs immediately, not just on the weekly schedule.

## 2026-11-02 (8th run): Dependency audit

Before: frontend 24 advisories (1 critical, 12 high), server 7 (2 critical, 3 high).

Done:
- **Sorted the advisories by what they affect.**
  - Frontend production code had 1: `ws` through `@supabase/supabase-js`.
  - The server (`server.js`, Express) had 5, incl. the critical `proxy-addr` IP spoofing.
  - Everything else was dev tooling (Vite dev server, ESLint, the Supabase CLI).
- **Removed `express` from the frontend package.** It was listed in both `dependencies` and `devDependencies`, but no frontend code imports it. Also removed the frontend `start` script, which pointed to a `server.js` that doesn't exist there. The real static server is `server.js` at the repo root.
- **Ran `npm audit fix` (without `--force`) in both packages.** It only applies updates within the existing version ranges, e.g. Vite 7.3.1 → 7.3.7, esbuild, ws, express's dependencies, and tar in the Supabase CLI.
- **After:**
  - Server: 0.
  - Frontend production: 0.
  - Frontend dev: 6 moderate, all `minimatch < 11.0.1` inside ESLint. There's no fix, because ESLint 10 also uses `minimatch` 10. It's accepted and documented in the README: only ESLint reads those glob patterns, and they come from our own config.

Verified (Node 22.23, npm 11): `npm test` 151/151, `npm run lint` clean, `vite build` passes (no demo code in the bundle), server `npm test` 12/12. `npm run demo` starts on Vite 7.3.7 and the app loads with no console errors.

## 2026-11-02 (7th run): Rest timer

Done:
- `src/lib/restTimer.js`:
  - `useRestTimer()` stores the end time; a 250 ms interval checks it, but state only changes when the shown second does, so the app re-renders about once a second.
  - `remainingSeconds()` rounds up, `formatClock()`.
  - `signalRestDone()` vibrates (where supported) and plays a short Web Audio beep, and never throws.
- `RestTimer` component:
  - Full version in the workout form footer: start *Pauza 1:30*, or countdown with +30 s and stop, then *Pauza skončila · OK*.
  - Compact version in the desktop top bar and the mobile app bar while the form is closed.
- The timer lives in `App`, so it survives closing the form and switching pages. Adding an exercise starts it automatically.
- New setting **Pauza po přidání cviku**: off, 1:00, 1:30 (default), 2:00, 3:00.
- Top bar stays one row while the timer runs:
  - The email is hidden below 1280 px.
  - Below 1100 px, +30 s (still in the form) and the brand name are hidden.
  - The pill's close button is 28 px.
- On mobile the timer gets its own full-width row above Zrušit / Uložit.
- 13 new tests (151 in total):
  - Countdown, done, +30 s, stop, and a delayed-interval case, all with fake timers (`fireEvent`, because user-event waits on timers the fake clock controls).
  - Auto start on/off in the form.
  - A whole-app test that the timer keeps running after the dialog closes.
  - The extended preferences test.

Verified (Node 22.23): `npm test` 151/151, `npm run lint` clean, `vite build` passes. In the browser (`npm run demo`):
- After *Přidat cvik* the footer counted down from 1:30.
- After closing the form the top-bar pill kept counting.
- At the end the pill showed *Pauza skončila · OK*.
- The top bar is one row at 900, 1024 and 1222 px.
- On mobile the timer sits in the app bar and has its own row in the form (46 px buttons).
- No console errors.

Not verified: vibration and sound on a real phone (the emulated browser has neither).

## 2026-11-02 (6th run): Start today's workout from the plan

Done:
- `src/lib/todaysWorkout.js`:
  - `plannedTypeFor(plan, date)`.
  - `todaysWorkout(plan, workouts, today)`: today's planned type, whether it's already logged, and the exercise names from the newest earlier workout of that type, de-duplicated.
  - `exercisesLabel()`: Czech plurals.
- Desktop: a *Dnes: Push* button in the top bar (hidden on rest days and once today's planned workout is logged; the tooltip shows "3 cviky jako út 27. 10.").
- Mobile: a *Dnes* card at the top of the overview, with three states: *Začít*, rest day, or ✓ already logged.
- Workout form: a new `plannedExercises` prop shows *Dnešní cviky* as chips.
  - Tapping one selects it (or fills it in as a custom name if it isn't in the type's list), which fills in last time's numbers and shows the overload suggestion.
  - Added exercises get a ✓.
- 15 new tests (138 in total): 9 for the lib, 5 for the form, and 1 whole-app test that pins the date to a Friday with `vi.useFakeTimers({ toFake: ["Date"] })`.
- Fixed a stale comment in `adherence.js` (it still mentioned `node --test`).

Verified (Node 22.23): `npm test` 138/138, `npm run lint` clean, `vite build` passes. In the browser (`npm run demo`, Monday 2 Nov):
- *Dnes: Push* opened the form with 02.11.2026, Push and Bench / OHP / Triceps Pushdown from 27 Oct.
- Tapping Bench showed Minule + Návrh, and after adding it the chip got a ✓.
- After saving, the button disappeared.
- Mobile card showed "3 cviky jako út 27. 10.", or "✓ … je zapsaný" after logging.
- The top bar stays one row at 1024 and 1366 px, and the dashboard still fits one screen.
- No console errors.

## 2026-11-02 (5th run): Progressive overload suggestion

Done:
- `src/lib/progression.js`: `suggestProgression(last, { repRange, units })` using double progression:
  - Below the top of the range: +1 rep at the same weight.
  - At or above the top: the next plate step (2.5 kg / 5 lb, snapping odd weights up to the grid) and back to the bottom of the range.
  - Bodyweight: +1 rep.
  - The result is stored in kg; imperial steps are computed in lb.
- New setting **Rozsah opakování** (4–6, 6–10 default, 8–12, 12–15), validated with the other preferences.
- Workout form: under *Minule*, a *Návrh* row such as *4×7 · 87,5 kg (+1 opakování)* or *4×4 · 90 kg (horní hranice 4–6 → přidej váhu)*. The *Použít návrh* button fills it in. The prefill on choosing an exercise is still last time's numbers, so nothing heavier gets filled in without a tap.
- `WEIGHT_STEP` moved from the form to `progression.js`, so the − / + weight buttons and the suggestion share one step size.
- 15 new tests (123 in total): 10 for `progression.js`, 4 for the form, 1 whole-app test (rep range from Settings → suggestion). Also 1 extended preferences test.

Verified (Node 22.23): `npm test` 123/123, `npm run lint` clean, `vite build` passes. In the browser (`npm run demo`): Bench Press showed *Návrh: 4×7 · 87,5 kg (+1 opakování)* and *Použít návrh* filled in 4 / 7 / 87,5. On mobile (375×812) the rows wrap cleanly, buttons are 44 px, there is no overflow and there are no console errors.

Limitations: one rep range for all exercises; every logged set is assumed completed (no per-set data).

## 2026-11-02 (4th run): "Last time" numbers and − / + buttons in the workout form

Picked from the owner's list of features lifters value (Strong / Hevy comparisons): "previous" numbers next to each exercise and fast logging were the top two, and both are cheap with the existing data.

Done:
- `src/lib/history.js`:
  - `lastPerformance(workouts, name, { onOrBefore })`: the newest workout up to a date that contains the exercise (case-insensitive), with all its entries.
  - `stepNumber()`: +/− with a minimum and without floating-point drift.
- Workout form:
  - Choosing an exercise shows *Minule (út 27. 10.): 4×6 · 87,5 kg* and fills in sets, reps and weight (converted to lb when needed).
  - A custom name shows the hint while typing, with a *Použít* button.
  - App passes the other workouts as `history`, so an edited workout never shows itself.
- New `NumberStepper` component: − / + around the number input. Steps: 1 for sets and reps; 2.5 kg or 5 lb for weight. Buttons are 46 px on mobile, with labels like "Váha (kg): přidat 2,5".
- 18 new tests (108 in total): 11 for `history.js`, 6 for the form, 1 for the whole app.

Verified (Node 22.23): `npm test` 108/108, `npm run lint` clean, `vite build` passes. In the browser (`npm run demo`): Bench Press showed *Minule (út 27. 10.): 4×6 · 87,5 kg* and filled in 4 / 6 / 87,5, and + changed 87,5 to 90. On mobile (375×812): no overflow, buttons 46×46 px, no console errors.

Known: switching between the desktop and mobile layout while the dialog is open clears the form, because each layout renders its own dialog. This was already the case before.

## 2026-11-02 (3rd run): Component and whole-app tests, two bugs fixed

Done:
- Moved the frontend tests from `node:test` to **Vitest** (jsdom) and added **React Testing Library** + `user-event`. Vitest reuses the Vite config, so JSX and imports work the same as in the app. The 68 existing lib tests only changed their import line. The root server tests stay on `node:test`.
- Wrote tests that failed first and then fixed what they found:
  - **Bug: a failed workout save lost the data.** The dialog closed even when Supabase returned an error (shown only in an `alert()`). Now `handleSave` returns whether it succeeded; on failure the dialog stays open, keeps everything typed in and shows the error inside the dialog.
  - **Validation in the workout form**: the form accepted 0 sets, empty or fractional reps and negative weights (the `min`/`step` attributes aren't enforced, because "Přidat cvik" isn't a submit button). Now sets and reps must be whole numbers from 1 to 100, and weight a number from 0 to 1000 in the chosen unit. Errors appear inline (`role="alert"`) instead of `alert()`.
- New tests: `WorkoutForm` (11), `WeeklyPlan` + `PlanAdherence` (7), and `App` (4) on the demo client, including server failures, simulated by swapping `supabase.from` for a failing query.
- 90 tests in total.

Verified (Node 22.23): `npm test` 90/90, `npm run lint` clean, `vite build` passes. The new tests failed before the fixes (8 form tests and the failed-save app test). In the browser (`npm run demo`): the inline error shows above the dialog buttons; no console errors.

Noticed, not changed: `npm audit` reports 24 advisories in existing dependencies (vite, ws, eslint tooling, express deps…), 1 of them critical. They were there before this change; the new test packages don't add any.

## 2026-11-02 (2nd run): Plan adherence, workouts schema in the repo

Done:
- Ran the `weekly_plans` migration on the live Supabase project (owner approved) and merged PR #5. Checked: the table exists, RLS is on, 3 policies (select / insert / update) for `authenticated`.
- New `src/lib/adherence.js`: `currentWeekStatus()` (per day: done / other / missed / today / upcoming / rest / extra), `weeklyAdherence()` (last 8 weeks, sessions matched by type, so moved days still count), `completedWeekStreak()`. Weeks start on Monday and are computed through the calendar, not by adding milliseconds, so daylight saving changes don't shift them.
- New `PlanAdherence` card above the weekly plan (desktop: plan tab; mobile: Plan page): this week as 7 cells, 8 bars, streak. Each day and bar has a text description for screen readers and a tooltip.
- `supabase/migrations/20261101000000_workouts.sql`: the live `workouts` schema, read from the database with a read-only query (`id` is a uuid, not a bigint as the README used to say). Plus `20261103000000_workouts_user_date_index.sql`, an index for the main query, applied to the live project with the owner's go-ahead (checked: index valid).
- 14 new tests (68 in total).

Verified (Node 22.23): `npm test` 68/68, `npm run lint` clean, `vite build` passes. In the browser on `npm run demo`: the card shows 0/5 this week and 3/5 bars (the demo logs 3 sessions a week); switching Friday and Saturday to rest updated it to 0/3 with 7 full bars and a 7-week streak. Mobile 375×812: no horizontal overflow; no console errors.

Not verified: the card with real account data.

Found in the live schema (not changed):
- `workouts.user_id` has no foreign key to `auth.users`, so deleting a user leaves their workouts behind.
- `created_at` has no default, so it stays empty.

## 2026-11-02: Weekly plan saved in Supabase

Done:
- New table `weekly_plans` (`supabase/migrations/20261102000000_weekly_plans.sql`): one row per user, `days` stores only the 7 workout types (day names are UI labels), a check constraint on the array length, and RLS policies for select / insert / update with `(select auth.uid()) = user_id`. No delete policy; deleting the user cascades.
- `src/lib/weeklyPlan.js`: `normalizeWeeklyPlan()` turns a stored row (or a UI plan) into exactly 7 valid days and falls back to the default day by day, so a malformed row can't break the UI. `planToDays()` is the reverse.
- `src/lib/weeklyPlanStore.js`: `loadWeeklyPlan()` (`maybeSingle`, default plan when there is no row), `saveWeeklyPlan()` (upsert on `user_id`) and `createLatestSaver()`, which runs one save at a time and sends only the newest plan, so quick edits can't be saved out of order.
- App: the plan loads after login and resets on logout; every change is saved; the plan selects are disabled while loading; an inline status line shows saving / saved / errors instead of an `alert`.
- Demo client: per-table storage, `upsert` with `onConflict`, `maybeSingle`, and `.single()` now errors on 0 or 2+ rows like PostgREST.
- 16 new tests (54 in total): normalization, the store against a fake client, the save queue's ordering and status reporting, and the demo client round trip.

Verified (Node 22.23): `npm test` 54/54, `npm run lint` clean, `vite build` passes and the bundle contains no demo code. In the browser on `npm run demo`: changed two days → "Plán uložen.", logged out and in again → the changed plan was loaded back; on the 375×812 mobile layout a change saved too; no console errors.

Not verified: the migration and the RLS policies against a real Supabase project (no project credentials here); the error states in the browser (covered only by unit tests).

## 2026-11-01 (4th run): UI redesign, settings, demo mode

Done:
- New design system in plain CSS: near-black surfaces, a deep purple accent (or blue / green / amber), soft gradients only on highlighted cards (the "last 7 days" tile, the chart, the login card), and one consistent style for buttons, inputs, segmented controls, cards and navigation. Inline styles and the old `screen.height` card sizing are gone.
- Responsive layout chosen by viewport width (`useMediaQuery`), with a manual override:
  - Desktop: a top bar plus one dashboard. On windows at least 900×700 it fits one screen and only the lists scroll; smaller or zoomed windows scroll the page. Records and the weekly plan share a tabbed card.
  - Mobile: an app bar, tabs (Přehled / Tréninky / Plán / Nastavení), a bottom tab bar with a central + button, 44 px touch targets, and the form as a full-screen sheet.
- Settings page: accent colour, spacing (comfortable / compact), layout (auto / desktop / mobile), units (kg / lb). Stored in `localStorage` (like the logged-in user) and validated on load (`src/lib/preferences.js`).
- Imperial units everywhere: summary, list, records, chart and form input. Storage stays in kg.
- A visible toggle for "stats from all workouts / filtered workouts". Before, it could only be switched by clicking a plan day, and never switched back.
- Native `<input type="date">` instead of the custom date chip (it also had a UTC parsing issue), labels on every form field, inline login errors, Escape and backdrop click close the dialog.
- `npm run demo`: an in-memory Supabase stand-in with sample data (`src/demo/`), swapped in by a Vite alias only in demo mode.
- 13 new unit tests for preferences and unit conversion (38 in total).

Verified in a browser on the demo (Node 22, Vite dev server):
- 1366×768, 1280×720 and 1920×1080: the dashboard fits the viewport with no page scroll.
- 1024×600: falls back to page scrolling.
- 768×1024 tablet, 390×844 and 360×640 phones, and 200% zoom (683×384): no horizontal overflow; all mobile controls are at least 44 px.
- Desktop forced on a phone and mobile forced on a monitor: all navigation reachable.
- Accent, density and units persisted across a reload; saving a workout in lb shows the same lb value again; edit, Escape, plan-day filtering and logout work.
- `npm run lint` clean, `npm test` 38/38, `vite build` passes, and the production bundle contains no demo code.

Not verified: real devices (only emulated viewports in a Chromium-based browser), Safari/Firefox, and the app against the real Supabase project.

## 2026-11-01 (3rd run): server.js is static-only

Done:
- Removed the old in-memory API from `server.js` (register/login with plaintext passwords, `x-user-id` header "auth", `/api/debug-users` listing every email). The app has used Supabase for auth and data since then, so nothing called it.
- `server.js` now only serves `my-react-app/dist`: long cache headers for hashed `/assets`, SPA fallback to `index.html`, JSON 404 for `/api/*`, no `X-Powered-By`. It exits with a clear message if the frontend isn't built. `createApp()` is exported for tests.
- Fixed the root `start` script (it pointed to a non-existent `server/` folder) and added `npm test`.
- Removed unused dependencies `pg`, `better-sqlite3` and `cors` (49 packages fewer in the lockfile).
- 12 server tests (`node:test` + `fetch` against a fake build folder) and a new `Server` CI workflow.

Verified: `npm test` at the root (12/12 on Node 18.12); manual run of `npm start` against the committed `dist/` (`/`, `/dashboard`, `/vite.svg` 200; `/api/login` JSON 404); missing build exits with code 1.

## 2026-11-01 (2nd run): Lint clean, 1RM progress chart

Done:
- Fixed all 4 lint errors and made lint blocking in CI.
  - `WorkoutForm` no longer copies its `initial*` props into state inside an effect; `App` remounts it with `key={editingId ?? "new"}` instead.
  - `WorkoutFilters`: removed the unused handlers and the dead `FakeDateInput` component (it also loaded an icon from a third-party site). The date pickers now call `onChange` with a plain object, like the type select, instead of an updater function that only worked because the parent passed `setFilters` directly.
  - `createDefaultWeeklyPlan` moved to `src/lib/weeklyPlan.js`; removed the unused `DAYS` constant.
- New: 1RM progress chart below the personal records. `oneRepMaxHistory()` in `stats.js` and `scaleSeries()` in the new `chart.js`, drawn as inline SVG without a chart library.
- 25 unit tests in 8 groups (6 new).

Verified: `npm test` (25/25 on Node 22.23, also passes on 18.12), `npm run lint` (0 problems), `vite build` on Node 22 in a fresh copy with a clean `npm ci`. Not verified: the chart in a browser (the app needs a Supabase login).

## 2026-11-01: Stats module, personal records, repo cleanup

Done:
- Moved filtering and statistics out of `App.jsx` / `StatsPanel.jsx` into pure functions in `my-react-app/src/lib/stats.js`.
- Fixed date handling: `new Date("YYYY-MM-DD")` is UTC midnight, so "last 7 days" could drop today's workout just after midnight (or shift by a day west of UTC). Dates are now parsed as local calendar days.
- New: a personal records panel showing the heaviest weight and the best estimated 1RM (Epley, sets of 1–10 reps) per exercise.
- 19 unit tests in 6 groups (`npm test`, built-in `node:test`).
- GitHub Actions workflow (Node 22): `npm ci`, test, lint (non-blocking), build.
- Stopped tracking `node_modules/` (root and frontend), `.DS_Store` files and `my-react-app/.env`. Added `my-react-app/.env.example`. The files are still in git history.
- Wrote the README.

Not verified locally: `vite build` and the UI. The local `node_modules` came from another OS (rollup and esbuild native binaries are missing) and the local Node is 18.12, below Vite 7's minimum. CI runs the build on Node 22.

## Next steps (in order)

1. A real rest notification on an Android phone (22nd run; the browser pane blocks notifications, so only a stand-in was checked). Later, for the plate calculator, if wanted: a sled weight per machine (some lifters log plates + sled), and a way to turn the calculator on for exercises the name doesn't mark as plate-loaded.
2. Decide on the `workouts` schema gaps: FK `user_id → auth.users on delete cascade`, `created_at default now()`.
3. Apply `supabase/migrations/20261211000000_exercise_muscles.sql` to the live project (owner) and check a
   choice on two devices. Then, for sets per muscle, if wanted: the average of the trend's weeks with data next
   to the select.
4. Try the Strong and Hevy import with a real export from each app (the reader follows openweight's description
   of the formats) and look at which names it matches.
