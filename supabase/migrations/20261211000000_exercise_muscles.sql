-- Muscles assigned by hand to exercise names the sets-per-muscle card doesn't know
-- ("Sled Push" -> quads), so the choices follow the user to another device.
-- Run it in the Supabase SQL editor (or with `supabase db push`). Until it is run,
-- the app keeps the choices in the browser only (and logs a warning).

create table if not exists public.exercise_muscles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The app's key for a name: trimmed and in lower case, e.g. "sled push".
  exercise_name text not null check (char_length(exercise_name) between 1 and 100 and exercise_name = btrim(exercise_name)),
  -- One of the card's muscle groups, or "none" (conditioning, counted for no muscle).
  -- Keep in step with MUSCLE_CHOICES in my-react-app/src/lib/muscles.js (a test compares them).
  muscle text not null check (muscle in ('chest', 'shoulders', 'triceps', 'back', 'biceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs', 'none')),
  updated_at timestamptz not null default now(),
  -- One choice per name; the app upserts on these columns.
  unique (user_id, exercise_name)
);

alter table public.exercise_muscles enable row level security;

-- An upsert needs select, insert and update; undoing a choice needs delete.
create policy "Users read their own exercise muscles"
  on public.exercise_muscles for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users create their own exercise muscles"
  on public.exercise_muscles for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update their own exercise muscles"
  on public.exercise_muscles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own exercise muscles"
  on public.exercise_muscles for delete to authenticated
  using ((select auth.uid()) = user_id);
