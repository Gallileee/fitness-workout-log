# Trying the app without an account, and tests in real browsers (2026-12-30)

Problem: the live app starts with a sign-in form, so whoever comes from a link (a recruiter, a friend) sees nothing of it without
giving an e-mail. And everything the browser does itself (dialogs, focus, layout, storage) is checked by hand, in Edge only.

## Part 1: `/?demo`

- The sign-in page offers *Vyzkoušet s ukázkovými daty*, a link to `?demo`. A query, not a path: it works on any static host.
- The demo is the real app and the real build with another client: `supabaseClient.js` loads the in-memory one (`src/demo/`) in its
  own chunk, so other visitors don't download it. It never contacts Supabase.
- **It must not touch the visitor's own data.** They can have an account, a queue of unsent workouts and settings on the same
  address. In the demo `browserStorage()` gives a storage in memory, and the app reads and writes only through it.
- Half a year of believable training (`src/demo/publicDemo.js`): progress that slows down, lighter weeks, a holiday, a set that
  went worse. Dates count back from today, numbers are the same for everybody.
- A line on every page says that the data is made up and changes aren't kept, with a way to the sign-in page.
- No install offer: the installed app would open the sign-in page.

## Part 2: Playwright in CI

- Against the production build, on the demo, so no account, secret or server is needed: Chromium on a desktop and WebKit (the
  engine of Safari) as an iPhone.
- What jsdom can't check: the history's native dialog (Escape, focus, over the form), horizontal overflow on every page, a workout
  from start to records, that the demo sends nothing to Supabase and leaves `localStorage` alone.
- axe on every page and dialog: no violations of WCAG 2.1 A and AA.
- New development dependencies: `@playwright/test`, `@axe-core/playwright`. Nothing new in the app.

## Acceptance criteria

- `/?demo` on the live site opens the filled app; the visitor's `localStorage` is byte for byte the same afterwards.
- The main bundle doesn't grow by the demo (checked by the build test) and the service worker doesn't fetch it in advance.
- CI runs both browsers in a few minutes and keeps the report when it fails.
