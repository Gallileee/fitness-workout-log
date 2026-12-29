# Warm-up sets, and a rest that survives a reload (2026-12-29)

Problem: a warm-up written down today counts as work: it adds volume and sets per muscle. So lifters leave it out,
and the import throws it away. And a reload (or a phone that closed the tab) forgets the running rest.

## How a warm-up is stored

An entry of the same shape, next to the working ones, with the number of sets under another name:
`{ id, name, sets: 0, warmupSets: 2, reps: 5, weight: 40 }`. No migration (`exercises` is `jsonb`).

A flag (`sets: 2, warmup: true`) would be simpler to read, but a tab with the version from before (updates wait for
the lifter) doesn't know it and would count the warm-up as work, silently, and for good after an edit from its offline
queue. With `sets: 0` everything that multiplies or adds up `sets` leaves it out by itself, there and in any code
written later.

What the version before does with it: volume, sets per muscle, *Minule → Použít* and *Návrh* stay right. It shows
`0×5 · 40 kg` in the history, keeps the entry when the workout is edited online, and hides the set buttons of that
exercise. Unavoidable: a draft or a queued new workout written by the new version and then opened by the old one
loses its warm-ups (the working sets stay); a warm-up heavier than all working sets could show as a record there.

## Every consumer

| Where | Warm-ups |
| --- | --- |
| volume, last 7 days, average | out |
| records table, *Rekord* marks, record to beat, 1RM chart | out |
| sets per muscle, trend, first week, assigned names | out |
| *Minule*, *Použít*, *Návrh* | out; a day with only warm-ups of the exercise isn't "last time" |
| templates | out: one target per exercise; an exercise with only warm-ups isn't in it |
| history, *Dnes*, conflict, the form | shown on their own line, *Rozcvička: …* |
| ticking off sets | in: they are done one by one too, named *Rozcvička 1* |
| plan adherence, number of workouts, today's exercise names | the workout counts whatever is in it |
| CSV export | own rows: `sets` 0 and a new last column `warmup_sets`; an older version refuses such a file by line |
| CSV import | reads files with and without the column |
| Strong and Hevy import | kept as warm-ups instead of skipped |
| "already in the account" (import) | compares working sets only, so a file imported before warm-ups existed isn't added again |
| draft, offline queue, device copy | kept |

## Acceptance criteria

- *Rozcvičovací série* in the form and in the set editor (new and saved workouts). After adding a warm-up the exercise
  stays chosen. *Stejně i další série* never turns working sets into warm-ups or back.
- *+ rozcvička* on an exercise loaded with plates proposes the empty bar × 10, 50 % × 5, 70 % × 3, 85 % × 2, each rounded
  down to what the plates allow, without repeats. Not for dumbbells and cables: the app doesn't know their steps.
- A running rest is there after a reload or a closed app, with the right time. One that ended while the app was away
  shows *Pauza skončila* for ten minutes, rings only within two, and never twice. *OK*, stop and sign-out forget it.
- Other tabs show the same rest, and one of them rings.
- 44 px targets, no horizontal scroll at 375 and 320 px, keyboard. No migration or dependency.
