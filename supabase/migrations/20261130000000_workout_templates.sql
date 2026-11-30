-- Workout templates: a saved list of exercises (with target sets, reps and weight)
-- to start a new workout from, e.g. "Push A". Saved from a workout in the history,
-- used in the new-workout form, deleted in Settings.
-- Run it in the Supabase SQL editor (or with `supabase db push`). Until it is run,
-- the app keeps working without templates and says they can't be saved.

create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40 and name = btrim(name)),
  -- "push", "pull", "legs", "fullbody", "core" or "other", like workouts.type.
  type text not null,
  -- [{ "name": "Bench Press (Barbell)", "sets": 4, "reps": 6, "weight": 80 }, ...], weight in kg.
  exercises jsonb not null check (jsonb_typeof(exercises) = 'array' and jsonb_array_length(exercises) between 1 and 30),
  updated_at timestamptz not null default now(),
  -- Saving under an existing name replaces that template (the app upserts on these columns).
  unique (user_id, name)
);

alter table public.workout_templates enable row level security;

-- An upsert needs select, insert and update; deleting a template needs delete.
create policy "Users read their own templates"
  on public.workout_templates for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users create their own templates"
  on public.workout_templates for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update their own templates"
  on public.workout_templates for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own templates"
  on public.workout_templates for delete to authenticated
  using ((select auth.uid()) = user_id);
