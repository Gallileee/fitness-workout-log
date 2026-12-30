# fitness-workout-log

A web app for logging gym workouts (push / pull / legs and more): record exercises with sets, reps and weight, filter your history, plan your training week and track progress with statistics and personal records.

It exists because most workout apps are either paid or bloated. This one does the few things I need: fast logging, a weekly PPL plan, and numbers that show progress.

**[Try it with sample data](https://fitness-workout-log.vercel.app/?demo&lang=en)**, no account needed. The interface is in English and Czech; this README calls things by their Czech names, and [`english.js`](my-react-app/src/lib/english.js) has both.

![The dashboard of the demo: workouts, the 1RM chart and the weekly plan](docs/screenshots/demo-1440.png)

## Features

- Sign up / log in (Supabase Auth); every user sees only their own workouts
- Create, edit and delete workouts (date, type, exercises, note), choosing exercises from a built-in list or entering custom ones
- **No browser pop-ups**: deleting asks inside the workout card (*Smazat celý trénink?* with *Zrušit* focused; Escape cancels), and a failed delete or load shows its error in the page, with *Zkusit znovu* when the workouts couldn't be loaded
- **Workout templates** (*Push A*, *Legs B*, …), saved to your account: the bookmark icon on a workout in the history saves its type and exercises (with their sets, reps and weight) under a name, the workout type by default; a name that's taken (in any letters) replaces that template. In *Nový trénink*, the *Šablona* field sets the type and offers the template's exercises as one-tap buttons (*Cviky ze šablony Push A*); picking one fills in last time's numbers, or the template's when there's no history, and the template's target stays next to *Minule* (*Šablona Push A: 4×6 · 85 kg*, *Použít*). Settings → Trénink lists the templates and deletes them after a confirmation
- **New workouts start as today's**: *Nový trénink* (or + on a phone) opens the form with today's date and, on a training day, the planned type and the exercises from your last workout of that type as one-tap buttons (*Dnešní cviky*). Tapping one fills in last time's numbers; added ones get a ✓
- **Saving with no signal**: a new workout saved while the phone has no connection isn't lost to an error. It goes to a queue in the browser, the dialog closes as after a save, and the workout shows in the list (and in the stats) marked *Čeká na připojení*, under a line with *Odeslat teď*. It is sent when the connection comes back, the next time the app loads, or on that button. The workout's id is made in the browser, so a request that did reach the server before the connection dropped isn't saved twice.

  ![A workout waiting for a connection at the top of the list](docs/screenshots/offline-queue-1440.png)
- **Editing and deleting with no signal**: a change to a saved workout waits in the browser too (*Úprava čeká na připojení*, *Smaže se po připojení* with *Nemazat*) and is sent after the new workouts. A workout still in the queue can be edited and deleted as well. If the workout changed or disappeared on another device in the meantime, nothing is overwritten: its card shows both versions and you pick one. The same goes for a page left open for days

  ![A workout changed in two places, with both versions and the choice](docs/screenshots/edit-conflict-375.png)
- **Opens with no signal**: after one visit online, the app itself opens without a connection, so a workout can be started and saved in a basement gym. A workout the server refuses is marked with the reason, doesn't hold up the others, and can be thrown away (*Zahodit*) after a confirmation

  ![A workout refused by the server, with the reason and the Zahodit button](docs/screenshots/refused-workout-1440.png)
- **History with no signal**: the workouts, weekly plan and templates from the last visit are kept in the browser, so *Minule*, the overload suggestion, today's exercises, records and charts work offline too, and the list and the phone's overview say from when they are (*Vidíš tréninky uložené v zařízení z 22. 12. v 18:05*). They can be edited and deleted there as well; if the account has a newer version, the same choice between two versions decides. Online, the copy is on screen at once and the account's answer replaces it. Signing out removes it from the device

  ![The history on a phone with no signal](docs/screenshots/offline-history-375.png)
- **Installs like an app**: with its own icon and window, opening offline too. Once there are three saved workouts, the overview offers it (*Nainstalovat* where the browser can, the steps for Safari on an iPhone or iPad), never during a workout; *Ne, díky* hides the offer for good and Settings → Účet keeps the button

  ![The install offer on the overview of a phone](docs/screenshots/install-offer-375.png)
- **New versions wait for you**: after a deploy the app offers *Načíst novou verzi* instead of reloading by itself, and not while a workout is being logged
- **Unsaved workouts come back**: a new workout is kept in the browser after every change (date, type, exercises, note), so a reload, a phone closing the tab in the background or a tap outside the dialog doesn't lose it. The next *Nový trénink* opens with it and says so (*Neuložený trénink z 13. 12. ve 14:05 je zpátky.*), with *Zahodit* to start today's workout instead. Saving removes it; a failed save keeps it. Editing a saved workout doesn't use it
- **Last time** (*Minule*): choosing an exercise shows what you did the last time you logged it, for example *4×6 · 87,5 kg*, and fills in sets, reps and weight from it
- **Overload suggestion** (*Návrh*): the next step after last time, using double progression (e.g. *4×7 · 87,5 kg (+1 opakování)*), applied with one tap; the general rep range is set in Settings, and any exercise can have its own (*Rozsah pro tento cvik*, e.g. 12–15 for lateral raises, 4–6 for squats)
- **Rest timer**: adding an exercise starts a countdown (1:30 by default; 1:00–3:00 or off in Settings), and *Pauza 1:30* starts one by hand, e.g. between sets. It's in the form and, on desktop, always in the top bar (on mobile the app bar shows it while it runs). It has +30 s and stop, keeps running when the form is closed and after a reload, and vibrates and beeps when it ends. With *Upozornit na konec pauzy* on (Settings → Trénink), a rest that ends while the app is in the background also shows a system notification
- **Every set as it was done**: each exercise in the form shows its sets as buttons (*8×80*). When the third set went worse than planned, tap it and change its repetitions or weight; *Stejně i další série* copies it to the rest, *+ série* and *Odebrat sérii* change how many there are. It works while training and when editing a saved workout. Sets that differ stay one exercise everywhere: *8, 8, 7 · 80 kg + 1×6 · 75 kg* in the history, *Dnes* and *Minule*. Volume, records and sets per muscle count what was really done, and *Návrh* raises the weight only after every set at the working weight reached the top of the range (the import from Strong and Hevy already stored such sets, so nothing changes in the database)

  ![One set of an exercise opened in the workout form on a phone](docs/screenshots/set-by-set-375.png)
- **Warm-up sets**: *Rozcvičovací série* in the form or in a set's editor marks a set as a warm-up. It is shown on its own line (*Rozcvička: 1×10 · 20 kg + 1×5 · 42,5 kg*) and ticked off like the others, but volume, records, the 1RM chart, sets per muscle, *Minule*, *Návrh* and templates leave it out. For an exercise loaded with plates, *+ rozcvička* fills in the empty bar, 50 %, 70 % and 85 % of the working weight, rounded down to the plates your gym has

  ![Proposed warm-ups in the workout form on a phone, two of them ticked off](docs/screenshots/warmup-sets-375.png)
- **Ticking off sets**: each exercise in a new workout has one wide button (*Série 2 hotová*) that counts the set and starts the rest, so a set takes one tap, always in the same place. *Vrátit sérii* takes the last one back. The count comes back with an unsaved workout after a reload

  ![Ticking off sets on a phone](docs/screenshots/tick-sets-375.png)
- **− / + buttons** for sets, reps and weight (steps of 1, and 2.5 kg or 5 lb), so common changes take one tap
- Filter the history by workout type and date range (both dates inclusive)
- Summary: number of workouts, total volume (sets × reps × kg), volume over the last 7 days, average volume per workout
- **Personal records**: the heaviest weight and the best estimated one-rep max for each exercise
- **Records where they happen**: the workout that holds an exercise's heaviest weight or best estimated 1RM is marked (*Rekord*, *Rekord 1RM*) in the history, on the phone's overview and in the open form. The form shows the record to beat under *Minule* and says when the typed numbers beat it (*Rekord: 107,5 kg, nově 110 kg*). An exercise done for the first time has no mark

  ![The record to beat in the workout form](docs/screenshots/record-form-375.png)
- **Everything about one exercise**: tapping its name (in the history, on the phone's *Dnes*, in the records, or *Historie* in the workout form) opens its best sets, the 1RM chart and every session with its warm-ups and records. Best sets are the ones no other set beats in weight and repetitions at once, so each row is a target worth beating. It opens over the workout form, which keeps what was typed

  ![Best sets, the 1RM chart and the sessions of the squat on a phone](docs/screenshots/exercise-history-375.png)
- **Says when a lift is stuck**: after four workouts in a row without a better set or more work, *Návrh* stops asking for one more repetition and offers one lighter workout instead, then takes you back to the numbers from before it. The records mark such a lift *Stojí*, and its history says since when

  ![A stuck overhead press with the lighter workout to try](docs/screenshots/stalled-lift-375.png)
- **1RM progress chart**: pick an exercise and see its best estimated one-rep max per training day, with the change since the first logged day
- **Sets per muscle group** (desktop tab *Partie*, mobile *Tréninky → Pokrok*): this week's sets (Monday to Sunday) for ten muscle groups against a 10–20 sets band, with last week's number next to each and as a mark on the bar, so a neglected muscle shows before the week is over. The main muscle of an exercise gets the whole set, a helping one half (4 sets of rows = 4 for the back and 2 for the biceps). Exercises it can't place are listed under the bars, each with a picker to give it a muscle (or *Nepočítat* for conditioning); the choice is saved to your account (so it follows you to another device) and can be undone under *Přiřazeno ručně*. Arrows in the card's corner step back through older weeks (down to the first one you logged), each compared with the week before it, so a name logged last week can be assigned too. Under the bars, *Trend partie* shows one muscle's sets for the eight weeks up to the shown week as small bars over the same band (pick the muscle in the select or tap its name in the list; until then it shows the muscle with the most sets that week). Weeks before your first logged set are empty slots with a dash, not zeros. Below it, a table shows the same eight weeks for all ten muscles at once, tinted where a week was in or above the band

  ![The trend of one muscle and the table of all ten on a phone](docs/screenshots/muscle-table-375.png)
- Weekly PPL plan, **saved to your account** (Supabase table `weekly_plans`); clicking a day filters the history by that day's workout type
- **Plan adherence**: this week day by day (done / different type / missed / upcoming), completion for each of the last 8 weeks, each measured by the plan that applied that week (plan history), and a streak of fully completed weeks. A week's bar says which plan it was measured by, in its tooltip and, after a tap, in the line under the chart, and when that isn't today's plan (*Týden od 19. 10.: 3 z 3 · plán Po Push · Út Pull · St Legs (jiný než teď)*)
- Summary statistics for all workouts or only the filtered ones (toggle above the tiles)
- **Settings** (saved in the browser), in three sections (Vzhled, Trénink, Účet) of equal-height rows: 10 accent colours, 7 **font styles** for headings and numbers in the mood of game genres (arcade, terminal, sci-fi, fantasy, comic, tactical, or the default), comfortable/compact spacing, Auto/Desktop/Mobile layout, metric (kg) or imperial (lb) units, rep range for the overload suggestion (4–6, 6–10, 8–12, 12–15), rest timer length, rest notification, keep screen on
- **Keep screen on** (Settings → Trénink, off by default): *Při tréninku* keeps the phone from locking while a workout is in progress (the workout form is open or a rest is running, plus 5 minutes after the last rest, so it doesn't lock mid-set; saving the workout ends it once its rest is over), *Vždy* whenever the app is open. It uses the [Screen Wake Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API); the hint under the toggle says whether the lock is held, refused (e.g. battery saver) or not supported, and the toggle is disabled in browsers without the API
- **Plate calculator**: for barbell exercises (recognised by name, e.g. *Barbell*, *Deadlift*, *Front Squat*), the workout form shows the plates for each side of the bar under the weight, as text and as a small drawing of the sleeve. The bar (20 / 15 / 10 kg or 45 / 35 / 15 lb) and the plates the gym has are set in Settings → Trénink, with a separate plate list for kg and lb. A weight that can't be loaded exactly shows the heaviest load below it and how much is missing. Plate-loaded machines (*Leg Press*, *Hack Squat*, *Plate Loaded*, *Sled*) count only the plates, two sides, and a T-bar row or landmine puts every plate on its one end. A select next to the result changes the loading for that exercise (Osa / Stroj (bez osy) / Jeden konec / Nezobrazovat), remembered per exercise name
- **CSV export** (Settings → Účet → *Stáhnout CSV*): every workout as `workouts-YYYY-MM-DD.csv`, one row per exercise (`date, workout_type, exercise, sets, reps, weight_kg, note, warmup_sets, rpe, superset, seconds`; a warm-up has 0 `sets` and its number in `warmup_sets`, so sums leave it out), UTF-8 with a BOM so Excel shows Czech characters. Exercise names and notes that start with `=`, `+`, `-` or `@` get a leading apostrophe, so a spreadsheet won't run them as formulas (CSV injection)
- **CSV import** (Settings → Účet → *Nahrát CSV*): reads a file from *Stáhnout CSV* back, also after it was edited and saved in Excel (semicolons and decimal commas are understood), so history from a spreadsheet or another account can be brought in. The file is only read in the browser; Settings first shows what it adds (*notebook.csv: 3 tréninky, 1 už máš, ty se přeskočí*) and saves only after *Importovat 2 tréninky*, in one request. Workouts already in the account (same date, type and working sets) are skipped, so importing the same file twice adds nothing. A wrong file imports nothing and lists the errors by line (*Řádek 3: neznámý typ tréninku „cardio“*); files over 5 MB or with more than 2000 workouts are refused. The last import can be undone: under the import button, *Poslední import: strong.csv, 1. 12. 14:05 – 12 tréninků* with *Vrátit import*, which asks first and deletes that import's workouts that are still there (ones deleted by hand since are skipped; edited ones go too)
- **Import from Strong and Hevy**: the same *Nahrát CSV* recognises a CSV exported from [Strong](https://www.strong.app/) or [Hevy](https://www.hevyapp.com/) by its columns. Their one row per set becomes this app's sets × reps × weight: consecutive sets of an exercise with the same reps and weight are one entry (*2×6 · 80 kg*, then *1×5 · 80 kg*), so the volume stays exact. Warm-up sets come in as warm-ups. Sets without reps (cardio, planks), Strong's rest timer rows and assisted sets (negative weight) are left out, and the preview says how many (*Vynechá se: 1 série bez opakování (kardio, výdrž)*). The workout type is guessed from the workout's name (*Push Day* → Push, *Nohy* → Legs; anything else is Other with the name in the note). Strong's file doesn't say its weight unit, so its preview asks (kg / lb, starting from the unit in Settings); Hevy's column names it. Pounds are converted to kg
- **Exercise names on import**: names the app doesn't know (neither in your workouts nor in its built-in list) are listed in the preview, each with a select: keep it as a new exercise, or save it under one of your or the built-in names, so it continues that exercise's history, *Minule*, overload suggestion, records and 1RM chart. Where exactly one known name clearly fits, it is filled in: word order, brackets, hyphens, plurals and abbreviations don't matter (*Barbell Bench Press*, *Chest Dip*, *Pull Up*, *Squat (Barbell)* → *Bench Press (Barbell)*, *Dips (Chest)*, *Pull-up*, *Squat (Barbell Back)*), and a name without equipment matches one with it, but different equipment or extra words (a grip, *Straight Bar*) never do. Your own spelling wins over the built-in one. The choices, *Nový cvik* included, are remembered (in the browser, like the other settings) after a successful import and fill in the next preview before any guess, so importing a newer export of the same app needs no clicks; a remembered name that no longer exists is guessed again. *Zapomenout* under the import button clears them
- **Demo without an account** ([`/?demo`](https://fitness-workout-log.vercel.app/?demo), also from the sign-in page): the real app with half a year of made-up training. It keeps everything in memory, so it sends nothing to Supabase and leaves the browser's own settings and unsent workouts alone
- **Repetitions in reserve** ([screenshot](docs/screenshots/reserve-375.png)): once all sets of an exercise are ticked off, the form asks how many repetitions were left in the last one; one tap, or none. Any set can have its own. The suggestion uses it: after a set to the limit it asks for the same again, and with three or more left it adds weight without waiting for the top of the range
- **A note and a rest of its own for an exercise** (in its history): *sedák na 4* is shown when the exercise is chosen in the form, and its sets start its own rest (1:00 to 5:00), also when the general one is off
- **Moving to another device** (Settings → Účet → *Přenos na jiné zařízení*): settings, goals and notes to exercises as a file. What is only on the other device stays there
- **The order of exercises** can be changed in the form with two buttons, for when a machine is taken. Ticked-off sets go along
- **Timed sets** ([screenshot](docs/screenshots/timed-375.png)): a plank, a hang or a carry is written in seconds (*3×45 s*, *1:30*). The form knows the usual ones by name, and *Na čas* switches any other. *Návrh* asks for 5 seconds more; volume and the 1RM estimate leave them out. Holds up to 10 minutes come from Strong and Hevy too
- **Supersets** ([screenshot](docs/screenshots/superset-375.png)): a button between two exercises in the form joins them (*A1*, *A2*, as in a gym). The rest then starts after both and not after each set, and the form shows whose turn it is. Exercises that were a superset last time, or in the template, are one again. They come along from Hevy and in the CSV
- **Summary after saving** ([screenshot](docs/screenshots/summary-375.png)): how many sets, the volume next to the last workout of the same type, and for each exercise whether it was better than last time, a record with what it was until now, and a goal it reached. *Sdílet* sends it as text through the phone's menu, or copies it
- **Renaming an exercise** (at the end of its history): in all workouts, templates and settings at once. With the name of another exercise the two become one, which is what an import or a typo needs. The app says first how many workouts will change and what it joins with. If the connection drops half way, the same again finishes it
- **Training calendar** ([screenshot](docs/screenshots/calendar-375.png)): a square for each day of the last weeks (up to a year, as many as fit), the brighter the more sets. It says how often the lifter trains and the longest time without a workout; choosing a day says what was done and shows it in the list. With a keyboard it is one stop, and arrows go from day to day
- **Goals** ([screenshot](docs/screenshots/goal-375.png), *Nastavit cíl* in the history of an exercise): a weight and repetitions, drawn as a line in the 1RM chart and shown in the form until they are reached. The app says when that could be, as a range or only the earliest day, and gives no date when the lift isn't rising, after a break, or with little training. See [how](#how-the-statistics-work)
- **English and Czech**: the browser's language to start with, then the choice on the sign-in page or in Settings. `?lang=en` in a link opens it in English. Dates, numbers, plurals and what a screen reader says change too; the English texts are downloaded only by those who use them
- **Demo mode for development** (`npm run demo`): the app with eight weeks of samples and no Supabase project

## Layout

- **Desktop** (wide windows): a top bar with navigation, the rest timer, *Dnes* and *Nový trénink* (the account email and logout are in Settings), then one dashboard with summary tiles, the filterable workout list, the 1RM chart, and tabs for the weekly plan (first, open by default) and records. The page scrolls as a whole (no card has its own scroll area); the workout list shows 10 workouts and *Zobrazit další* adds 10 more.
- **Mobile** (≤ 760 px, or chosen in Settings): an app bar, one section per tab. *Přehled* is a gym mode with only what you need between sets: a big rest timer (start with the default length or 1:00–3:00, then +30 s / stop) and *Dnes*: before anything is logged, last time's exercises of today's planned type and a big *Začít Pull* (or Push, …) button that opens the form for them, with the rest timer's start button stepping back to secondary; afterwards, what's logged so far. Every day and week in the plan adherence chart can be tapped to show its result under the chart, since touch screens have no tooltips. *Tréninky* has the history (*Seznam*) and progress (*Pokrok*: summary, 1RM chart, records); then *Plán* and *Nastavení*. and a bottom tab bar with a central + button. Touch targets are at least 44 px, and the workout form opens as a full-screen sheet.
- *Auto* picks the layout from the viewport width. A manual choice always keeps the navigation reachable: the desktop layout wraps on a phone, and the mobile layout is a centred column on a monitor.

## Tech stack

| Part | Choice |
| --- | --- |
| Frontend | React 19 + Vite 8 (`my-react-app/`) |
| Auth + database | Supabase (Postgres tables `workouts`, `weekly_plans` and `weekly_plan_history`, called directly from the browser) |
| Statistics | Pure functions in `my-react-app/src/lib/stats.js` |
| Weekly plan | Model in `src/lib/weeklyPlan.js`, loading/saving in `src/lib/weeklyPlanStore.js` |
| Fonts | Inter / system UI font for text; 6 OFL display fonts from Fontsource (Press Start 2P, VT323, Audiowide, Cinzel, Bangers, Black Ops One), bundled and each downloaded only when used |
| Charts | Hand-written inline SVG (`src/lib/chart.js` does the scaling), no chart library |
| Styling | Plain CSS with design tokens (custom properties) for colours, spacing and accent themes; media and container queries for layout. No UI or icon library |
| Tests | Frontend: Vitest + React Testing Library in jsdom (unit, component and whole-app tests). Server: built-in `node:test` |
| Static server | Express (`server.js`): serves `my-react-app/dist` only, no API |
| CI | GitHub Actions: install, test, lint, build; [workflow-guard](https://github.com/Gallileee/workflow-guard) checks the workflows themselves |

## Setup

Requires **Node.js 20.19+ or 22.13+** (needed by Vite 8 and ESLint 10).

The production build targets the browsers Vite 8 supports by default: Chrome / Edge 111+, Firefox 114+ and Safari 16.4+.

```bash
cd my-react-app
npm install
cp .env.example .env    # then fill in your Supabase URL and anon key
npm run dev             # http://localhost:5173
```

To try the app without Supabase, run `npm run demo` instead. It swaps the Supabase client for an in-memory one with eight weeks of sample workouts (`src/demo/`). Changes are lost on reload. The build has the same client in a chunk of its own (`publicDemo-*.js`), which only `/?demo` downloads.

### Supabase tables

The SQL for the tables is in [`supabase/migrations/`](supabase/migrations/). Run the files in name order in the Supabase SQL editor (or with `supabase db push`) to set up a new project:

| File | What it does |
| --- | --- |
| `20261101000000_workouts.sql` | The `workouts` table as it exists in the live project, with RLS. Don't run it on the live project; it already has the table. |
| `20261102000000_weekly_plans.sql` | The `weekly_plans` table (see below). Already applied to the live project. |
| `20261103000000_workouts_user_date_index.sql` | An index on `workouts (user_id, date desc)` for the app's main query. Already applied to the live project. |
| `20261124000000_weekly_plan_history.sql` | The `weekly_plan_history` table (see below), filled with each user's current plan. Applied to the live project on 2026-12-01. |
| `20261130000000_workout_templates.sql` | The `workout_templates` table (see below). Applied to the live project on 2026-12-01. |
| `20261211000000_exercise_muscles.sql` | The `exercise_muscles` table (see below). **Not yet applied to the live project.** |

`workouts` columns: `id` (uuid, primary key), `user_id` (uuid), `date` (date), `type` (text: `push`, `pull`, `legs`, `fullbody`, `core`, `other`), `exercises` (jsonb: `[{ id, name, sets, reps, weight }]`, weight in kg; a warm-up has `sets` 0 and its number of sets in `warmupSets`), `note` (text), `created_at` (timestamptz).

Row Level Security is on for every table, and users can only reach their own rows. The anon key ships to the browser, so RLS is what keeps users' data separate.

### Weekly plan table

Run [`supabase/migrations/20261102000000_weekly_plans.sql`](supabase/migrations/20261102000000_weekly_plans.sql) in the Supabase SQL editor. It creates `weekly_plans` (one row per user: `user_id` primary key, `days` = a JSON array of 7 workout types, Monday first, `updated_at`) with RLS policies that let users read, create and update only their own row.

Without the table the app still works: the plan shows the default, edits stay in the page until reload, and the plan card says it couldn't be loaded or saved.

### Plan history table

Run [`supabase/migrations/20261124000000_weekly_plan_history.sql`](supabase/migrations/20261124000000_weekly_plan_history.sql) after the weekly plan migration. It creates `weekly_plan_history` (primary key `user_id` + `week_start`, a Monday; `days` like `weekly_plans.days`; `updated_at`) with the same RLS policies, and copies every saved plan in as the plan for the week it was last saved in. Each plan save then also upserts the row for the current week (the Monday in the user's local time), so the last plan saved in a week is the one that week is measured by.

Without the table the app still works: the plan loads and saves, and the adherence chart measures every week by the current plan (the console shows a warning).

### Templates table

Run [`supabase/migrations/20261130000000_workout_templates.sql`](supabase/migrations/20261130000000_workout_templates.sql). It creates `workout_templates` (`id`, `user_id`, `name` 1–40 characters, `type`, `exercises` jsonb with 1–30 entries, `updated_at`, unique `user_id` + `name`) with RLS policies to read, create, update and delete your own templates. The app saves with an upsert on `user_id,name`.

Without the table the app still works: the new-workout form has no *Šablona* field, and Settings says templates can't be loaded or saved.

### Assigned muscles table

Run [`supabase/migrations/20261211000000_exercise_muscles.sql`](supabase/migrations/20261211000000_exercise_muscles.sql). It creates `exercise_muscles` (`id`, `user_id`, `exercise_name` = the name trimmed and in lower case, 1–100 characters, `muscle` = one of the ten muscle ids or `none`, `updated_at`, unique `user_id` + `exercise_name`) with RLS policies to read, create, update and delete your own rows. The app saves with an upsert on `user_id,exercise_name`, deletes a row when a choice is undone, and uploads a device's earlier choices with `ignoreDuplicates`, so the account's rows win.

Without the table the app still works: the choices stay in the browser, as before, and the console shows a warning.

### Production build

```bash
cd my-react-app && npm run build   # outputs my-react-app/dist
cd .. && npm install && npm start  # serves the build on http://localhost:3000 (PORT to change)
```

## Tests

```bash
cd my-react-app
npm test            # all frontend tests once (Vitest)
npm run test:watch  # re-run tests on every file change
npm run lint        # must pass; CI fails on lint errors
npm run build && npm run e2e   # in real browsers; first: npx playwright install chromium webkit

cd ..
npm test        # server tests: static files, SPA fallback, removed API returns 404
```

What the frontend tests cover:
- `src/preloadPlugin.test.js`: the files `index.html` asks for in advance are the ones the app then needs, over 120 combinations of address, browser and stored choice.
- `src/i18n.test.js`: reads the source as a syntax tree and fails on a text that doesn't go through the translations, or has none.
- `src/lib/*.test.js`: the pure logic (statistics, dates, units, weekly plan, plan history, adherence, the save queue).
- `src/lib/workoutSync.test.js`: sending offline changes to the demo client as the server: conflicts, lost answers, edits made while the last one is on its way, two tabs, signing out in the middle.
- `src/serviceWorker.test.js`: the real service worker on a fake cache and network: opening offline, updates, half-finished deploys, and what it must leave alone.
- `src/components/*.test.jsx`: components as a user sees them: found by their labels and roles, driven with `user-event` (typing, clicking, choosing options). Includes the workout form's validation.
- `src/deviceCopy.test.jsx`: the whole app opened with no connection after a visit online: history, plan and templates from the copy, edits sent later, signing out.
- `src/exerciseHistory.test.jsx`: the history of an exercise in the whole app: every place that opens it, over the form, after signing out. `src/lib/exerciseHistory.test.js` checks the best sets against comparing every set with every other over 500 random logs.
- `src/goals.test.jsx`: a goal in the whole app: set, changed and removed, in the form until it is reached, and from another tab.
- `src/App.test.jsx`: the whole app on top of the in-memory demo client: adding a workout, importing a CSV file twice, saving the plan, and what happens when the server fails (the form stays open with the error and the entered data).

The browser tests (`my-react-app/e2e`, Playwright) run on the production build and its demo, in Chromium as a desktop and in WebKit, the engine of Safari, as an iPhone:
- `everyPage.spec.js`: every page and dialog breaks no WCAG 2.2 A or AA rule and no best practice that axe can check, and is never wider than the screen.
- `calendar.spec.js`: the training calendar fills its card, and a chosen day filters the list without moving anything.
- `goals.spec.js`: the form of a goal inside the history, and its line in the chart.
- `exerciseHistory.spec.js`: Escape, the focus and two dialogs over each other, which are the browser's work.
- `english.spec.js`: every page in English with nothing Czech left on it, and switching the language with a rest running.
- `security.spec.js`: a script, an image and a request put into the page by someone else are stopped by its Content Security Policy. Every other test runs under it too, and fails on anything it stops.
- `randomLifter.spec.js`: someone logs, edits and deletes in any order, in two tabs, reloads, and loses the signal, requests and answers; at the end the account has exactly the workouts it should. `RANDOM_RUNS=40 npm run e2e -- randomLifter` does more of it.
- `turnedPhone.spec.js`: the open form survives a change of the layout.
- `settingsFile.spec.js`: settings, a goal and a note from one browser to another, as a file.
- `account.spec.js`, `twoTabs.spec.js`: the app with an account, against a server played by the tests (`account.js`), which shows everybody only their own rows: signing in and out, a workout logged with no signal, a workout changed on two devices, two people on one phone, two tabs, the installed app opened offline, HTML typed as a name.
- `demo.spec.js`: from the sign-in page to the demo and back, exactly the files each start needs, a record from the form to the exercise's history, nothing sent to another address, `localStorage` untouched.

`src/test/setup.js` adds stand-ins for browser APIs that jsdom lacks (`matchMedia`, `ResizeObserver`) and cleans up after each test.

## Dependency audit

`npm audit` (last checked 2026-11-02):
- **Server** (repo root): 0 vulnerabilities.
- **Frontend production dependencies** (`npm audit --omit=dev` in `my-react-app`): 0 vulnerabilities.
- **Frontend dev tooling**: 6 moderate advisories, all from `minimatch < 11.0.1` inside ESLint ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), DoS through crafted glob patterns). There is no fix: ESLint 10, which the project uses, still depends on `minimatch` 10. Only ESLint reads those patterns, and they come from our own config, so the risk is accepted. Check again when ESLint moves to `minimatch` 11.

To re-check:

```bash
cd my-react-app && npm audit && npm audit --omit=dev
cd .. && npm audit
```

**Dependabot** ([`.github/dependabot.yml`](.github/dependabot.yml)) opens update PRs every Monday morning (Prague time). CI runs on them like on any PR.
- Frontend: minor and patch updates come grouped into one PR for dev tools and one for runtime packages (React, Supabase), at most 5 open at a time.
- Server: minor and patch updates in one PR.
- GitHub Actions: checked monthly, in one PR.
- Major versions come as separate PRs, one per package, so each breaking change can be reviewed on its own.

## How the statistics work

- **Volume** = Σ sets × reps × weight. Missing, negative or non-numeric values count as 0.
- **Last 7 days** = today and the 6 calendar days before it. Workout dates (`YYYY-MM-DD`) are read as local calendar days, not UTC timestamps, so the result doesn't depend on your timezone or the time of day.
- **Estimated 1RM** uses the Epley formula `weight × (1 + reps / 30)`. Only sets with 1–10 reps count, because the estimate gets unreliable at higher rep counts. A single rep counts as its own weight.
- **Personal records** merge exercise names case-insensitively and skip bodyweight entries (weight 0). A record repeated later keeps its first day. The *Rekord* marks (`src/lib/records.js`) need an earlier day to beat, and take weights within 0.06 kg as the same one, because the form rounds them.
- **Units**: weights are always stored in kg. In imperial mode they are shown and typed in lb (1 lb = 0.45359237 kg); typed pounds are saved to 0.01 kg, so they show the same value again.
- **Today's workout** = the planned type for today's weekday. Its exercises come from the newest *earlier* workout of that type, with duplicates (case-insensitive) removed. The shortcut is hidden on rest days and once a workout of the planned type is logged today. An exercise that isn't in the built-in list for that type is filled in as a custom name.
- **Last time** = the newest workout, on or before the date of the workout being entered, that contains the exercise (names matched case-insensitively). An edited workout never shows itself. If its sets differ, all of them are shown and the working sets are filled in. For a custom name the hint appears while typing, and *Použít* fills it in.
- **Sets that differ** (`src/lib/setLog.js`) are stored as entries of the same exercise next to each other, each with equal sets: 2×8 and 1×7 at 80 kg, then 1×6 at 75 kg. The same exercise again after another one stays separate.
- **Warm-ups** (`src/lib/warmups.js`) are entries next to the working ones with `sets` 0 and `warmupSets` instead, so whatever counts `sets` leaves them out by itself, also a tab that still runs the version from before them. That version shows them as *0×5 · 40 kg*, keeps them when it saves an edit, and drops them only from an unsaved workout it opens. Its queue would drop them too, so a new workout with warm-ups waits offline among the changes, as a change from nothing, which it sends as it is. The import compares working sets only, so a Strong file imported before warm-ups were kept doesn't add its history twice (nor its warm-ups to those workouts).
- **Working sets** of an exercise = the weight most sets were done with (the heavier one of two), the fewest repetitions with it, and the number of sets at that weight or up to 10 % less. A heavier single, a marked warm-up or a lighter unmarked one doesn't count.
- **Overload suggestion** (double progression, `src/lib/progression.js`), built from the working sets of last time:
  - The rep range is the exercise's own one if it has one (preference `exerciseRepRanges`, keyed by the trimmed, lower-case name, at most 200 entries), else the general one (default 6–10). An own range equal to the general one is kept, so it doesn't move when the general range changes; *Obecný* removes it.
  - Below the top of the rep range: same weight, one more rep.
  - At the top, but some of the sets were done with less weight: the same weight for all of them first.
  - At or above the top: the next weight step (2.5 kg, or 5 lb in imperial mode), back to the bottom of the range. Odd weights snap up to the plate grid (83 → 85 kg).
  - Bodyweight entries (weight 0): one more rep.
  - It assumes every logged set was completed, because the app stores one row per exercise (e.g. 4×6), not each set.
- **A stuck lift** (`src/lib/stall.js`): four sessions in a row, at least 14 days after the last better one. Better means a set that no earlier one beats in weight and repetitions at once, or over 1 % more work. A session with at most 90 % of the last working weight and less work is a rest: it clears the count, and *Návrh* then goes back to the numbers before it. A break over 21 days starts from nothing, and a lift left alone for 28 days isn't judged. The numbers are this app's own choice, set to be late rather than wrong: a simulated lifter who gets better every third session is never called stuck.
- **Rest timer** (`src/lib/restTimer.js`): it stores the time it ends, not a tick count, so it stays right when the browser slows down timers in a background tab or on a locked phone. The time is kept in `localStorage` too: a reload or a reopened app goes on with it, other tabs show the same rest, and only one of them rings: the one it was started in, or if that one is closed, another 1.5 seconds later (a [Web Lock](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) decides which; without https there is none, and then several could ring). A rest that ended while the app was away or the phone slept rings only within two minutes, is shown as *Pauza skončila* for ten, and is then forgotten. Vibration needs a phone browser that supports it (not iOS Safari); the beep uses the Web Audio API.
- **Ticked off sets** (`SetTracker.jsx`) are only a helper while training: the count is kept in the browser with the unsaved workout and never sent to the account. A workout is saved with the sets that were entered, whether they were ticked off or not.
- **Weekly plan saving**: each change is saved with an upsert on `user_id`. At most one save runs at a time; changes made meanwhile are merged and only the newest plan is sent next, so a slow request can't overwrite a newer plan. The card shows *Ukládám… / Plán uložen.* or the error.
- **Plan adherence**: weeks run Monday to Sunday. This week, a planned day is *done* when a workout of the planned type was logged that date. For the 8-week bars, each past week uses the newest plan saved in that week or before (a week older than the whole history uses the oldest plan; the current week always uses the plan on screen), and days may move within the week: for each type, completed = min(planned sessions, logged workouts of that type), so three legs days don't make up for a missed push day. The streak counts fully completed weeks back from last week; the current week joins it once it's complete, so the streak doesn't reset every Monday. A past week whose plan had only rest days (a holiday, a deload) shows an empty outline and neither counts nor breaks the streak.
- **Rest notification** (`src/lib/restNotification.js`, `public/sw.js`): turning the setting on asks for permission from that click. The notification is shown only when the page is hidden (on screen the app says *Pauza skončila* itself), replaces an older one (tag `rest-timer`) and is closed when you come back or start the next rest. Android Chrome allows page notifications only through a service worker, so the app's worker (below) shows it and brings the app back when it is tapped. Without a worker the page's `new Notification()` is used. The timer also sets a one-off timeout for the end, because Chrome may run repeating timers in a long-hidden tab only once a minute.
- **Opening offline** (`public/sw.js`, `appShellPlugin.js`, `src/lib/appUpdate.js`): a hand-written service worker with a fixed list of files. The Vite plugin writes the list (page, scripts, styles, icon; fonts are saved when first used) and a version made from their contents into `sw.js` during the build. The worker answers only for those files, from the cache first; Supabase requests, other origins and other paths pass through untouched, so no user's data is in the cache. An update downloads completely or not at all, waits, and takes over on *Načíst novou verzi* or once every tab is closed. The cache name includes the base path, so two builds on one origin don't mix. The dev server has the same worker with an empty list, which caches nothing. To switch the offline cache off, deploy `public/sw.js` as it is in the repository: it removes the caches.
- **Installing** (`public/manifest.webmanifest`, `src/lib/installApp.js`): the manifest's addresses are relative, so it works under any Vite `base`, and it has no `id`, which would be the same for every build on one origin. The manifest and icons are in the service worker's file list like the other built files, so changing one makes a new version. The browser's install event (`beforeinstallprompt`) comes once and possibly before React renders, so it is caught when the file loads and kept until the button is pressed. The PNG icons are drawn from `public/icon.svg`.
- **Changes made offline** (`src/lib/pendingChanges.js`, `src/lib/workoutSync.js`): the `workouts` table has no version column, so a change remembers the whole version it was made on, and the `update` or `delete` names it in its conditions (date, type, exercises and note). The database compares and writes in one step, so normally nothing can slip in between (the exceptions are under Limitations); when no row matches, the app reads the workout and decides: the change is already there, another version is (ask), or it's gone. Several edits of a workout stay one change against the first version. A version that was sent without an answer is remembered as possibly saved, so a lost answer doesn't look like someone else's edit. Changes have their own `localStorage` key next to the new workouts', because an earlier release would take an edit for a new workout and drop it. Saving online goes through the same code.
- **One form, one workout** (`App.jsx`): a new workout gets its id when the form opens and keeps it, in the draft too, until it is saved, so a second tap, a repeated request or a reload can't store it twice. While a save is on its way the button says *Ukládám…*; what is typed meanwhile keeps the form open and is saved into the same workout. A later change of a workout waits for the answer to the earlier one and builds on it.
- **Copy on the device** (`src/lib/deviceCopy.js`): one `localStorage` key per user and part, written after each load and each change that reached the account, never from a list that didn't load. A change is applied to the stored copy, not to the tab's own list, so an older tab can't bring old data back. The rows are stored exactly as they came, because an edit made offline is sent only if the account still has the version it started from. When a new copy can't be stored, the old one is removed rather than left to show deleted workouts.
- **Signed in while offline** (`src/lib/session.js`): Supabase's access token lasts an hour and can't be renewed without a connection, which supabase-js reports as "no session". The app keeps the user then and signs out only when the session is really gone. It also checks the session before every load and save of workouts, because supabase-js would otherwise send them with the anonymous key.
- **Keep screen on** (`src/lib/wakeLock.js`): browsers drop a wake lock whenever the tab is hidden, so the `useWakeLock` hook requests it again on every `visibilitychange` to visible, never holds two at once, and releases it when the setting is turned off or the app closes. *Při tréninku* (`src/lib/workoutSession.js`): there's no "start workout" button, so `useWorkoutInProgress` goes by what the lifter does: busy while the form is open or the rest timer is running or says *Pauza skončila*, then a 5-minute grace period, skipped when the workout was saved. The state is adjusted during render, not in an effect, so the lock is never dropped and requested again between a rest and the grace period.
- **Plate calculator** (`src/lib/plates.js`): "take the heaviest plate that fits" fails with some plate sets (with only 15s and 10s, 20 a side is 10 + 10, but greedy takes a 15 and gets stuck), so `loadBar` solves a small unbounded knapsack over the weight per side. It counts in hundredths divided by the plates' greatest common divisor, so 1.25 kg plates stay exact and 500 kg needs only a few thousand steps. It picks the heaviest reachable load not above the target, then the fewest plates, heaviest first. Weights are in the display unit, because a 20 kg plate is not 44.09 lb on the bar.
- **Sets per muscle** (`src/lib/muscles.js`): every logged set but a warm-up counts (bodyweight too), whatever its reps or weight. Built-in exercises have their muscles listed; other names are matched by the movement in them, specific ones first (a leg curl before a curl, an upright row before a row, a Romanian deadlift before a deadlift). Secondary muscles count half, the "fractional" method that fit the data best in Pelland et al.'s 2024 dose-response meta-regression ([preprint](https://sportrxiv.org/index.php/server/preprint/view/460)). The 10–20 band is a common rule of thumb for growth, not a prescription. A muscle chosen by hand for a name wins over the map and the rules and counts as that name's one main muscle; the choices are kept in the account (`exercise_muscles`, `src/lib/exerciseMusclesStore.js`) with a copy in the browser's preferences (`exerciseMuscles`). The first sign-in on a device after this change uploads the browser's earlier choices once (a name the account already has keeps the account's muscle); after that the account's choices replace the browser's copy at each sign-in, and signing out clears the copy. Without the table the browser's copy is used as before and the console shows a warning; a save that fails is also only logged. The card always uses the whole log, not the filtered history. The week picker resets to this week when the card is opened again. The trend (`muscleTrend`) counts exactly like the bars, hand-assigned names and half sets included; a week before the first logged set is `null` (no data), a later week without the muscle is 0. The table of all muscles is a real `<table>` from the same counting (`muscleTrends`, one pass over the log), with each week's date and the band in words for a screen reader.
- **1RM chart** shows one point per training day: the best estimate from any set that day. Points are evenly spaced, so the x axis shows the order of sessions, not the time between them.
- **When a goal is reached** (`src/lib/goals.js`): the pace is the median of the change per day between every two workouts at least two weeks apart, over the last 12 weeks or since the last break of three weeks. A few bad days or a lighter week don't move a median, as they would a fitted line. The earliest day is a faster pace that keeps up. The latest one is the slower of the last 12 and 6 weeks, slowing down further, and isn't given when it is over half a year away. On 24,000 simulated lifters whose progress slows or stops, 1 in 200 was there before the earliest day and about 4 in 5 of those with a range by its end (`goals.test.js` keeps watch over both). Simulated, not measured on people.

## Security

- Every row in the database belongs to a user, and Supabase's row level security lets nobody else read or change it (`supabase/migrations`). The key in the browser bundle is the public one.
- The sign-in is kept in `localStorage`, as supabase-js does it, so a foreign script in the page could take it. A Content Security Policy (`my-react-app/securityPlugin.js`) lets the browser run only the app's own files and talk only to the app and its Supabase project. The build writes it into `index.html`.
- `vercel.json` adds what only headers can say: no other site may show the app in a frame, files are what they say they are. Files with a hash in their name are cached for a day, not longer: Vercel puts the header on a missing file too, and the service worker keeps them anyway.
- What a user types is never put into the page as HTML, and the CSV export disarms cells that a spreadsheet would run as a formula.

## Limitations

- Settings are stored per browser (`localStorage`), not in the Supabase account, so they don't follow you to another device by themselves; a file moves them (Settings → Účet). The exceptions are the weekly plan, templates and the muscles assigned by hand.
- A closed app can't ring: a rest that ends meanwhile is announced when the app is opened again. *+ rozcvička* is only for exercises loaded with plates, since the app doesn't know the steps of dumbbells and cables; there a warm-up is added by hand.
- A lift trained on light and heavy days in turn is never called stuck, because every light day clears the count.
- The overload suggestion knows how hard a set was only when the lifter says so. The 1RM estimate doesn't use it, so that records stay comparable with older ones. Per-exercise rep ranges can only be changed in the workout form (no list of them in Settings).
- The plan history starts when its migration is run: weeks before that are measured by the plan saved then (the oldest known). Plan changes are filed by week, so a change on Thursday also counts for that Monday to Wednesday.
- The CSV export follows the language on the screen: semicolons and decimal commas in Czech, as a Czech Excel expects, and commas with decimal points in English. The other kind of Excel needs *Data → From Text/CSV*. The import reads both.
- The CSV import reads the app's own columns (`date, workout_type, exercise, sets, reps, weight_kg, note` and, if they are there, `warmup_sets` and `rpe`, with dates as `YYYY-MM-DD`) and Strong and Hevy exports. Neither app documents its CSV; the reader follows their 2024–2025 exports as handled by the open-source [openweight](https://github.com/radupana/openweight) converter, and was not tried with a real export file from either app. From them, only reps and weight are kept: RPE, exercise notes, durations, distances and supersets are dropped, and dates in numeric day/month order (`01/02/2024`) are refused as ambiguous. The name matching is word-based and English: it doesn't know that *Skull Crusher* is a *Lying Triceps Extension*, and remembered choices stay in the browser they were made in (up to 200 names, the oldest go first). Consecutive rows with the same date, type and note become one workout, so two separate workouts with the same date, type and note next to each other in the file are merged. Only the last import can be undone, and only in the browser it was made in (its workout ids are kept in `localStorage`, per user); deleting them goes in batches of 100, so a connection lost halfway leaves the rest to undo again.
- Keep screen on needs Chrome/Edge 84+, Safari 16.4+ or Firefox 126+ over https (or localhost). On iOS before 18.4 it doesn't work in an app added to the Home Screen. Embedded browsers may refuse it, which the hint then shows.
- The plate calculator assumes a pair of every enabled plate is always free, and guesses the loading from the exercise name. An exercise the name doesn't mark as plate-loaded (e.g. a custom *Chest Press*) has no calculator and no picker; naming it *... (Plate Loaded)* turns it on. The sled's own weight is never counted for machines.
- The rest notification relies on the page still running: a phone that freezes the browser in the background (locked screen, battery saver) shows it when it wakes the page, which can be late. On iPhone, notifications only work in the app added to the Home Screen (iOS 16.4+). Embedded browsers may block them; the Settings hint then says so.
- The workout types stay English (*Push*, *Pull*, *Legs*, …) in Czech too: they are gym jargon, and the owner decided to keep them (2026-11-24). The installed app's description is in Czech, and messages from Supabase (a wrong password) are in English in both languages.
- The muscle map is a fixed, simplified one (ten groups; traps count as back, adductors and forearms aren't tracked) and the name rules are English. A custom name the rules don't know is listed as *Nezapočítáno* rather than guessed, and can be given one muscle by hand (not a main and a helping one). Only this week's unknown names are offered: a name logged only last week stays uncounted there until it is logged again. Once a device has loaded the choices from the account, choices made there while the account can't be reached are saved to it when the connection comes back, but are replaced by the account's if the app is closed before that; the one-time upload is per device, so on a browser shared by two people, the earlier choices go to whoever signs in first.
- The unsaved workout is kept only in the browser it was typed in (`localStorage`, per user, up to 50 exercises), so it doesn't move to another device. It stays after sign-out, so a session that expires mid-workout doesn't lose it; on a shared computer it can be read in the browser's storage until it is saved or thrown away.
- The queue holds up to 20 new workouts and changes to 50 saved ones, in the browser they were made in; when it is full, the form stays open. It stays there after signing out and is sent when the same user signs in again, so on a shared computer it can be read in the browser's storage until then. After opening the app offline without a copy of the history (see below), only workouts with a waiting change are listed, so only those can be edited.
- When a workout was changed in two places, the choice is between whole versions; they aren't merged. A new workout that reached the account without the app learning of it and was then deleted on another device is saved again. A workout whose exercises and note take over about 6 kB in an address is compared just before the write rather than in it, which leaves a moment for another device's change. The same goes when something in front of the database blocks the request for the text in its address (a firewall that takes a note for an attack), or when the connection drops during the write, which the browser reports the same way: the retry then checks only the date and type in the write itself. If the firewall blocks the text in the request's body as well, the change is marked as refused.
- Opening offline needs https (or localhost) and one earlier visit online. If the sign-in had expired, renewing it can take supabase-js up to about a minute and a half after the signal returns, and signing out offline takes about 25 seconds. The heading font shows offline only if it was used online before.
- The copy of the history is as old as the last visit online on that device, and until sign-out it can be read in the browser's storage on a shared computer. It takes at most 1.5 million characters (thousands of workouts); beyond that the oldest are left out, and the list and the CSV export say so. If the browser's storage is full, there is no copy. The plan can be changed with no connection once it was loaded on that device; when two devices change it, the last change wins.
- The install button shows only in browsers that hand the page their install prompt (Chrome, Edge and others built on Chromium); Firefox on Android has it only in its menu. On an iPhone the installed app has its own storage: it needs its own sign-in, and settings, an unsaved workout and a queue stay in Safari (so the offer waits until the queue is empty).
- Goals, and notes and rests of exercises, are kept in the browser too, and move in the same file; an account would need a new table. There is one goal for an exercise, with a weight and at most 10 repetitions.
- The 1RM chart labels only its highest and lowest value; exact values per workout are in the point tooltips.

## Next steps

See [PROGRESS.md](PROGRESS.md).
