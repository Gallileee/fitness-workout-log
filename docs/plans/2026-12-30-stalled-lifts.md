# Saying when a lift is stuck (2026-12-30)

Problem: *Návrh* always asks for more: one more repetition, then more weight. When the last four workouts didn't manage it, it asks for the
same again, forever. And after a deliberately lighter workout it goes on from the lighter weight, as if the lifter had lost strength.

## The rule

One pass over an exercise's sessions, oldest first (`lib/stall.js`). A session is

- **better** when it has a set no earlier set beats in weight and repetitions at once (`bestSets`), or over 1 % more work in total;
- **lighter** when its working weight is at most 90 % of the session before and it is less work: a rest, not a failed attempt. It clears the count;
- otherwise an **attempt**.

A lift is stuck after 4 attempts in a row, at least 14 days after it last got better. The bar is high on purpose: a false alarm costs a
lifter progress, a late one costs a week. Therefore also:

- A break over 21 days starts from nothing: getting back to old weights isn't being stuck.
- Nothing is said about a lift not done for 28 days.

## What the app says

- **Form**, instead of *Návrh*: a lighter workout, one set less (at least 2 stay, unless there was only 1) with 90 % of the weight, rounded down to 2.5 kg or 5 lb.
  Without a weight: one set less.
- **Form after a lighter workout**: back to the numbers from before it (*zpátky po lehčím tréninku*).
- **Exercise history**: how many workouts, since when, and the same lighter workout.
- **Records table**: *Stojí* next to the name, which opens the history.

## Interfaces

- `liftProgress(sessions, { on }) -> { stalled, attempts, betterOn, lighter, before }`: `sessions` from `exerciseSessions` (newest first), `on` a
  Date; `betterOn` the day of the last better session; `lighter` whether the newest session was one, `before` the entries of the one before it.
- `lighterWorkout({ sets, reps, weight }, units) -> { sets, reps, weight }`.

## Acceptance criteria

- Simulated lifters: one who gets better at least every third session is never called stuck over 1,000 random logs; one who repeats the same is
  called stuck at the fourth attempt, and following the advice once clears it.
- Warm-ups change nothing. Rounding to 0.1 kg isn't progress.
- The demo has one stuck lift. Nothing new is stored, no migration, no dependency.
