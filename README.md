# Fitness tracker

A workout log for people who train push / pull / legs. It remembers what you did last time, says what to try today, and keeps working in a basement gym with no signal.

**[Try the demo](https://fitness-workout-log.vercel.app/?demo&lang=en)**: half a year of made-up training, no account needed. In English and Czech.

![The dashboard: workouts, the 1RM chart with a goal, and the weekly plan](docs/screenshots/en-1440.png)

![On a phone: last time and the suggestion, a superset, and the summary after saving](docs/screenshots/en-phone.png)

## What it does

- **Fast logging.** Last time's numbers are filled in. One wide button ticks off a set and starts the rest. Warm-ups, supersets, timed holds and sets that went differently than planned are all there.
- **What to do today.** A suggestion by double progression, which takes into account how hard the last set was. When a lift is stuck for four workouts, it proposes a lighter one instead.
- **Progress.** Records, estimated 1RM, sets per muscle group, a training calendar, and goals with an honest range of dates instead of one invented day.
- **Works offline.** The app opens, shows the history and saves workouts without a connection, and sends them later.
- **Your data stays yours.** CSV export and import, also from Strong and Hevy.

[Everything it does, and what it doesn't](docs/FEATURES.md)

## How it is built

React 19 and Vite on the front, Supabase (Postgres with row level security) behind it, hosted on Vercel. Plain CSS and hand-written SVG charts; the only runtime dependencies are React, the Supabase client and six fonts.

Parts that were harder than they look:

- **Sending offline changes exactly once.** An answer can get lost after the server has saved the workout, the same workout can be edited on another device, and two tabs can share one queue. Each change remembers the version it was made on, a conflict is shown to the lifter, and one tab sends at a time. One bug was only found by running a test 60 times: a lock between tabs is faster than `localStorage`. ([`workoutSync.js`](my-react-app/src/lib/workoutSync.js), [`otherTabs.js`](my-react-app/src/lib/otherTabs.js))
- **Estimating when a goal will be reached.** The trend is a median of slopes, so one bad day doesn't move it, and progress is expected to slow down. The limits were chosen on simulated lifters. ([`goals.js`](my-react-app/src/lib/goals.js))
- **Two languages without a library.** The Czech text is the key, and a test reads the source as a syntax tree and fails on any text without a translation. ([`i18n.js`](my-react-app/src/lib/i18n.js), [`i18n.test.js`](my-react-app/src/i18n.test.js))
- **A service worker written by hand.** It never mixes files of two versions, and a new version waits until the workout is finished. ([`sw.js`](my-react-app/public/sw.js))

[How it works in detail](docs/HOW-IT-WORKS.md) · [Database](docs/DATABASE.md) · [Log of every change and why](PROGRESS.md)

## Tests

Over 1,300 unit and component tests (Vitest), and browser tests (Playwright) in Chromium and WebKit. CI runs all of them on every pull request.

- Every page and dialog is checked with axe against WCAG 2.2 AA.
- Random tests use the app in any order and compare it with a simple model. One plays a lifter with two tabs and a bad signal, another uses the workout form.
- The browser tests run under the same Content Security Policy as the live site and fail on anything it blocks.

## Run it

Needs Node.js 20.19+ or 22.13+.

```bash
cd my-react-app
npm install
npm run demo            # sample data, no Supabase needed: http://localhost:5173
```

With your own Supabase project: run the files in [`supabase/migrations`](supabase/migrations) (see [Database](docs/DATABASE.md)), then

```bash
cp .env.example .env    # the project's URL and anon key
npm run dev
```

```bash
npm test                # unit and component tests
npm run lint
npx playwright install chromium webkit    # once
npm run build && npm run e2e              # browser tests
```

`npm start` in the root serves the production build with a small Express server.
