# Sets per muscle: eight-week trend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the *Partie* card, show one muscle's weekly sets over the last eight weeks against the
10–20 set band, so a lifter sees whether a muscle is trending into the band or falling out of it,
not only this week against last week.

**Architecture:** One new pure helper, `muscleTrend(workouts, muscle, { weeks, today, assigned })`
in `src/lib/muscles.js`, buckets the log by Monday–Sunday week with the same counting as
`weeklyMuscleSets` (`musclesFor` with the hand assignments, primary 1, secondary ½, every logged set).
`MuscleVolume` renders it as a small bar chart under the rows, built from the same parts as the
plan-adherence week bars (`.adherence-weeks`) and the band colours of the rows. No SVG, no new
dependency.

**Tech Stack:** React 19, Vitest + Testing Library, plain CSS (App.css tokens).

**Spec:** PROGRESS.md next step 3, second half ("a small trend of one muscle's weekly sets over the
last eight weeks").

## Decisions

- **Which eight weeks:** the eight weeks ending with the week the card shows. On this week (the
  default) that is "the last eight weeks"; with the week picker on an older week, the trend follows
  it, so the bars and the rows above never disagree about which week is "now".
- **Weeks before the first logged set:** shown as empty slots (`sets: null`, no bar, a dash, read
  out as *bez záznamu*), not as zero and not omitted. Zero would read as "you skipped this muscle"
  for weeks before the lifter used the app; omitting them would make the chart change width and
  the date labels jump. A week after the first logged set with no sets for this muscle is a real 0.
  "First logged set" is `firstWeek(workouts)`, the same bound the week picker uses.
- **Which muscle:** a select *Trend partie* above the chart, and each muscle's name in the rows is a
  button (`aria-pressed`) that picks it, so tapping a row works on a phone and both are keyboard
  operable. Until the lifter picks one, the trend shows the muscle with the most sets in the shown
  week (first in the card's order on a tie).
- **Scale:** like the rows: the band with room above it (25 sets) or the biggest week.

## Acceptance criteria

1. Under the rows: a label *Trend partie* with a select of the ten muscles, then eight bars (oldest
   left) with the 10–20 band drawn across them, each bar's number and the week's start date under it.
2. Bars below the band are muted, in or above it accent (the rows' colours); the shown week has the
   dashed outline of the current week in the adherence chart.
3. Weeks before the first logged set: no bar, a dash for the number.
4. The bar list is an `ol` named *Série na partii {muscle} za 8 týdnů*; each item reads e.g.
   *Týden od 9. 11.: 12 sérií, v pásmu* or *Týden od 5. 10.: bez záznamu* (visually hidden text).
5. Tapping a muscle's name picks it in the select and marks the name pressed; the choice survives
   moving to another week.
6. 375 px: no horizontal overflow; light, dark and accent themes use only existing tokens.

## Review Focus

- Counting parity: the last two values of the trend equal `weeklyMuscleSets` this/last week for every muscle.
- Hand assignments and `none` count the same as in the rows; secondary sets are ½.
- A Sunday workout lands in the week that began six days before; invalid dates are ignored.
- Week picker on an older week → the trend's last week is that week.

### Task 1: `muscleTrend` in `src/lib/muscles.js`

- [ ] Tests (`muscles.test.js`): eight weeks oldest first with ISO from/to; primary 1, secondary ½;
      hand assignment and `none`; weeks before the first logged set are `null`, later empty weeks `0`;
      out-of-range and invalid dates ignored; parity with `weeklyMuscleSets`; custom `weeks`.
- [ ] Implement, `vitest run src/lib/muscles.test.js`.

### Task 2: trend in `MuscleVolume`

- [ ] Tests (`MuscleVolume.test.jsx`): default muscle, select changes it, row-name button picks it
      (`aria-pressed`), item texts incl. *bez záznamu*, trend follows the week picker, keyboard (Tab + Enter).
- [ ] Implement component + CSS (`.muscle-trend*`), mobile 44 px targets.

### Task 3: checks and docs

- [ ] `vitest run`, ESLint, `vite build`; mutation check of the key lines.
- [ ] Demo build in Edge with Playwright at 1440 and 375 px, light/dark/an accent theme; screenshots.
- [ ] PROGRESS.md entry, README.
