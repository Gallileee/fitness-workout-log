# Database

The SQL for the tables is in [`supabase/migrations/`](../supabase/migrations/). Run the files in name order in the Supabase SQL editor (or with `supabase db push`) to set up a new project:

| File | What it does |
| --- | --- |
| `20261101000000_workouts.sql` | The `workouts` table as it exists in the live project, with RLS. Don't run it on the live project; it already has the table. |
| `20261102000000_weekly_plans.sql` | The `weekly_plans` table (see below). Already applied to the live project. |
| `20261103000000_workouts_user_date_index.sql` | An index on `workouts (user_id, date desc)` for the app's main query. Already applied to the live project. |
| `20261124000000_weekly_plan_history.sql` | The `weekly_plan_history` table (see below), filled with each user's current plan. Applied to the live project on 2026-12-01. |
| `20261130000000_workout_templates.sql` | The `workout_templates` table (see below). Applied to the live project on 2026-12-01. |
| `20261211000000_exercise_muscles.sql` | The `exercise_muscles` table (see below). Applied to the live project on 2026-12-30. |

`workouts` columns: `id` (uuid, primary key), `user_id` (uuid), `date` (date), `type` (text: `push`, `pull`, `legs`, `fullbody`, `core`, `other`), `exercises` (jsonb: `[{ id, name, sets, reps, weight }]`, weight in kg; a warm-up has `sets` 0 and its number of sets in `warmupSets`; `rpe` is how hard the sets were; with `timed` true, `reps` are seconds; a weight below zero is help; exercises next to each other with the same `superset` are one), `note` (text), `created_at` (timestamptz).

Row Level Security is on for every table, and users can only reach their own rows. The anon key ships to the browser, so RLS is what keeps users' data separate.

## Weekly plan table

Run [`supabase/migrations/20261102000000_weekly_plans.sql`](../supabase/migrations/20261102000000_weekly_plans.sql) in the Supabase SQL editor. It creates `weekly_plans` (one row per user: `user_id` primary key, `days` = a JSON array of 7 workout types, Monday first, `updated_at`) with RLS policies that let users read, create and update only their own row.

Without the table the app still works: the plan shows the default, edits stay in the page until reload, and the plan card says it couldn't be loaded or saved.

## Plan history table

Run [`supabase/migrations/20261124000000_weekly_plan_history.sql`](../supabase/migrations/20261124000000_weekly_plan_history.sql) after the weekly plan migration. It creates `weekly_plan_history` (primary key `user_id` + `week_start`, a Monday; `days` like `weekly_plans.days`; `updated_at`) with the same RLS policies, and copies every saved plan in as the plan for the week it was last saved in. Each plan save then also upserts the row for the current week (the Monday in the user's local time), so the last plan saved in a week is the one that week is measured by.

Without the table the app still works: the plan loads and saves, and the adherence chart measures every week by the current plan (the console shows a warning).

## Templates table

Run [`supabase/migrations/20261130000000_workout_templates.sql`](../supabase/migrations/20261130000000_workout_templates.sql). It creates `workout_templates` (`id`, `user_id`, `name` 1–40 characters, `type`, `exercises` jsonb with 1–30 entries, `updated_at`, unique `user_id` + `name`) with RLS policies to read, create, update and delete your own templates. The app saves with an upsert on `user_id,name`.

Without the table the app still works: the new-workout form has no *Template* field, and Settings says templates can't be loaded or saved.

## Assigned muscles table

Run [`supabase/migrations/20261211000000_exercise_muscles.sql`](../supabase/migrations/20261211000000_exercise_muscles.sql). It creates `exercise_muscles` (`id`, `user_id`, `exercise_name` = the name trimmed and in lower case, 1–100 characters, `muscle` = one of the ten muscle ids or `none`, `updated_at`, unique `user_id` + `exercise_name`) with RLS policies to read, create, update and delete your own rows. The app saves with an upsert on `user_id,exercise_name`, deletes a row when a choice is undone, and uploads a device's earlier choices with `ignoreDuplicates`, so the account's rows win.

Without the table the app still works: the choices stay in the browser, as before, and the console shows a warning.
