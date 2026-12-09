# Assign a muscle to an unknown exercise — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A custom exercise the muscle rules don't know (*Sled Push*, *Turkish Get-up*) can be given a muscle by hand
from the *Nezapočítáno* line, so its sets start counting in the weekly sets-per-muscle card.

**Architecture:** The choice is a preference (`preferences.exerciseMuscles`, `{ "sled push": "quads" }`, stored in
`localStorage` like `exerciseRepRanges`). `musclesFor(name, assigned)` checks it before the built-in map and the
rules; `weeklyMuscleSets(workouts, today, assigned)` passes it through. `MuscleVolume` gets `assigned` + `onAssign`
and renders a select per unknown name and a *Zrušit* per assignment that this week's log uses.

**Tech Stack:** React 19, Vite, Vitest + Testing Library. No new dependencies.

**Spec:** PROGRESS.md next step 3 (first half: "let a custom exercise the rules don't know be assigned a muscle by
hand, from the *Nezapočítáno* line").

## Global Constraints

- Czech UI text; code and comments in English.
- One muscle per assignment, counted as primary (1 set = 1). A choice `"none"` means "don't count it" (conditioning)
  and removes the name from *Nezapočítáno* without adding sets.
- Map sanitised like the other per-exercise maps: lower-case keys, ≤ 100 chars, ≤ 200 entries, values only muscle ids
  or `"none"`.
- Keyboard: choosing in a select saves at once; focus then goes to the next unknown name's select, or, if none is left,
  to the *Zrušit* button of the name just assigned. *Zrušit* returns focus to that name's select.

## Review Focus

- Name typed with different case/spaces (*sled push* vs *Sled Push *) → same assignment (test in Task 1).
- Assignment for a built-in name in a hand-edited storage → the assignment wins (the user chose it) (Task 1).
- Stale/hand-edited value (`"legs"`, number, array) → dropped by the sanitiser (Task 1).
- Assignment whose exercise isn't in this or last week → not listed in the card (nothing to undo there) (Task 2).
- `"none"` → name disappears from *Nezapočítáno*, no muscle grows (Task 1 + 2).

---

### Task 1: the assignment in the counting

**Files:** Modify `my-react-app/src/lib/muscles.js`, `my-react-app/src/lib/preferences.js`; tests in
`muscles.test.js`, `preferences.test.js`.

**Interfaces — Produces:**
- `MUSCLE_CHOICES` = `[...MUSCLES ids, "none"]`.
- `musclesFor(name, assigned = {})` → assigned `"none"` → `{ primary: [], secondary: [] }`; assigned id →
  `{ primary: [id], secondary: [] }`; otherwise as today.
- `weeklyMuscleSets(workouts, today, assigned = {})`; each `unknown` entry keeps `{ name, sets }`.
- `assignedIn(workouts, today, assigned)` → `[{ key, name, muscle }]` for assigned names logged this or last week.
- preferences: `exerciseMuscles: {}` default, `sanitizeExerciseMuscles(value)`, `withExerciseMuscle(map, name, muscle)`
  (`""` removes).

Tests: `musclesFor("Sled Push ", { "sled push": "quads" })` → primary `["quads"]`; `"none"` → empty, and
`weeklyMuscleSets` leaves it out of `unknown`; built-in overridden; sanitiser drops `"legs"`, `3`, keeps `"none"`;
`withExerciseMuscle(map, "Sled Push", "")` removes.

### Task 2: the card and the app

**Files:** Modify `MuscleVolume.jsx`, `App.jsx`, `App.css`; tests in `MuscleVolume.test.jsx`, `App.test.jsx`.

- *Nezapočítáno* becomes a list: `Sled Push (4 série)` + select labelled *Partie pro Sled Push* (empty option
  *Přiřadit partii…*, the ten muscles, *Nepočítat (kondice)*).
- Below: *Přiřazeno ručně:* `Sled Push → Kvadricepsy` + *Zrušit* (accessible name *Zrušit přiřazení Sled Push*).
- App: `assigned={preferences.exerciseMuscles}`, `onAssign={(name, muscle) => setPreferences(... withExerciseMuscle ...)}`.

Tests: choosing *Kvadricepsy* calls `onAssign("Sled Push", "quads")`; with the assignment the row shows the sets and
the *Zrušit* item; *Zrušit* calls `onAssign(name, "")`; app round trip stores in `localStorage` and the quads row
grows; focus moves as in Global Constraints.

## Acceptance

`vitest run` green, ESLint clean, `vite build` passes, demo screenshots at 375 and 1440 px show the select and the
assigned line without horizontal scroll.
