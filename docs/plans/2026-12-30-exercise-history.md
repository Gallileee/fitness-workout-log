# Exercise history (2026-12-30)

Problem: "what have I done on squats since autumn, and what is my best set of five?" can't be answered in the app. The
form shows only the last time, the records table only the heaviest weight and the best 1RM estimate, the chart only
points. The rest is in the workout list, one workout at a time.

**Goal:** tapping an exercise's name shows everything about that exercise in one place.

**Approach:** pure functions in `lib/exerciseHistory.js`, a dialog in `components/ExerciseHistory.jsx`, and the chart
of `ProgressChart` split from its select so both use it. The numbers come from the same functions as the rest of the
app (`oneRepMaxHistory`, `standingRecords`, `formatSets`). No migration, no dependency.

## Decisions

- **Best sets, not a table of 1 to 10 repetitions.** A set is listed only when no other set had at least as many
  repetitions with at least the same weight (a Pareto front). 5×100 kg makes 3×95 kg uninteresting, so the list is short
  and every row is a real target. Weights within 0.06 kg are the same one, as for records (`lib/records.js`), and a tie
  stays with the earlier day. Exercises without a weight get one row: the most repetitions.
- **The whole log**, also when the history is filtered: the question is about the exercise, not about the filter.
- **A native `<dialog>`** opened with `showModal()`: it goes over the workout form, keeps the focus inside, gives it back
  to the name that was tapped, and Android's back gesture closes it. The form underneath keeps what was typed.
- **Opened from** the workout list, *Dnes* on the phone, the records table, and the form (*Historie* next to *Minule*).

## Interfaces

- `exerciseSessions(workouts, name, records?) -> [{ id, date, type, entries, record }]`, newest first; warm-ups are in
  `entries`, days without a valid date last.
- `bestSets(sessions) -> [{ reps, weight, date }]`, heaviest first.
- `<ExerciseHistory name workouts records units onClose />`, `<ExerciseName name onOpen />`,
  `<OneRepMaxChart workouts exercise units>{head}</OneRepMaxChart>`.

## Review focus

- Warm-ups never count as a best set, and a day with only warm-ups is still shown.
- The same exercise twice in one workout, and written in other letters, is one session.
- Escape in the history over the form closes the history only.
- A workout deleted or changed meanwhile: the dialog shows the new state, or says there is nothing.
- A year of training: the list shows 10 sessions and adds more on request.

## Acceptance criteria

- Tapping a name in all four places opens the dialog; closing returns the focus there; the form keeps its values.
- Best sets agree with a brute-force check over random logs.
- 44 px targets in the mobile layout, no horizontal scroll at 320, 375 and 1440 px, keyboard only works.
- Tests, lint and build pass; opening the dialog doesn't recompute the dashboard.
