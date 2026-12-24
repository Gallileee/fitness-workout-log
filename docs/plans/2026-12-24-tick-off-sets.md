# Ticking off sets while training (2026-12-24)

Problem: an exercise is written down as 4×8, but nothing shows which set comes next, and the rest between sets has
to be started by hand. The rest timer and the sets per muscle against last week already exist.

## Acceptance criteria

- Each exercise in a new workout has one wide button, *Série 2 hotová*. It stays in place, so it can be tapped
  without looking for the next one. A tap counts the set and starts the rest (not when the rest is off in Settings).
- *Vrátit sérii* takes the last one back. It doesn't start or stop a rest.
- After the last set the button says *Všechny série hotové* and does nothing more. The focus stays on it.
- The count comes back with the unsaved workout after a reload or a closed dialog.
- Ticking is optional and only a helper: the saved workout, its sets and the statistics are the same with or without
  it, and the count never goes to the account. An exercise is still saved with the sets that were entered.
- Not shown when editing a saved workout.
- One short screen reader message per tap; the countdown isn't read out.
- No horizontal scroll at 375 and 320 px. No new animation, migration or dependency.
