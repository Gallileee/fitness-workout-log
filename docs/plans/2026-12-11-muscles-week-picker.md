# Sets per muscle: week picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the *Partie* card show any earlier week, not only this one, so a lifter can compare
past weeks and assign muscles to unknown names logged in an older week.

**Architecture:** `MuscleVolume` keeps a week offset in state (0 = this week, −1 = last week, …) and
passes the shifted date to the existing `weeklyMuscleSets` / `assignedIn`, which already work for
"the week of a date and the week before". One new pure helper, `firstWeek(workouts)`, gives the
oldest week with a logged set, so the picker can't go into empty history.

**Tech Stack:** React 19, Vitest + Testing Library, plain CSS (App.css tokens).

**Spec:** PROGRESS.md next step 3 ("a week picker to look at older weeks; it would also let last
week's unknown names be assigned").

## Global Constraints

- No new dependencies. Czech UI copy; code and commits in English.
- Buttons at least 44 px tall on touch screens, focus never lost to `<body>`.
- The card still uses the whole log (the history filter doesn't change it).

## Acceptance criteria

1. The card head has *Předchozí týden* and *Další týden* buttons (chevron icons, accessible names)
   and the range label says *Tento týden*, *Minulý týden* or *Týden* + dates; the label is
   `aria-live="polite"`.
2. *Další týden* is disabled on this week; *Předchozí týden* is disabled on the oldest week with a
   logged set. Reaching either end moves the focus to the other button. With no older week
   than this one, there are no buttons at all.
3. In an older week the rows, the *minule* mark (the week before it), *Nezapočítáno* and
   *Přiřazeno ručně* all follow the shown week; assigning a name there works like today.
4. When nothing is in the two weeks on screen but older weeks exist, the empty-state text is
   shown with the picker, so older weeks stay reachable (today it was a dead end).
5. Away from this week a *Tento týden* button jumps back.

## Review Focus

- Log with invalid dates or zero-set exercises only → `firstWeek` returns null, no picker.
- A week across the October DST change → week ranges stay Monday–Sunday (date-only arithmetic).
- Focus on a disabled button after reaching the end → moved to the other button.
- 375 px: the head with three controls doesn't overflow.
- Assigning in an older week then going back to this week → the assignment still counts.

### Task 1: `firstWeek(workouts)` in `src/lib/muscles.js`

- [ ] Test (`muscles.test.js`): returns the ISO Monday of the oldest workout with ≥1 valid set;
      ignores invalid dates and exercises with no sets; `null` for an empty log.
- [ ] Implement, export. Run `npx vitest run src/lib/muscles.test.js`.

### Task 2: the picker in `MuscleVolume.jsx` + styles

- [ ] Tests (`MuscleVolume.test.jsx`): criteria 1–5 (labels, disabled ends, focus at the ends,
      older week's numbers and *minule*, assigning a last-week name, empty week with picker,
      *Tento týden* jump).
- [ ] Implement with `useState` offset, `addDays`, reuse the `data-focus` effect.
- [ ] CSS for `.muscles-nav`; README + PROGRESS.
- [ ] `npx vitest run`, `npx eslint .`, `npx vite build`; Playwright/Edge at 1440 and 375 px.
