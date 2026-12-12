-- Phase 4: energy burned and workouts from Garmin Connect (Personal API, read-only).
-- Additive only: two new tables. Nothing existing is changed.
-- Burned calories are shown for information; daily targets are not adjusted.

-- One row per user per day: Garmin's daily summary.
-- Today's row is partial ("so far") and is refreshed by each sync.
create table public.daily_activity (
  user_id        uuid not null references auth.users (id) on delete cascade,
  activity_date  date not null,
  resting_kcal   integer check (resting_kcal >= 0),
  active_kcal    integer check (active_kcal >= 0),
  total_kcal     integer check (total_kcal >= 0),
  steps          integer check (steps >= 0),
  intensity_minutes_moderate integer check (intensity_minutes_moderate >= 0),
  intensity_minutes_vigorous integer check (intensity_minutes_vigorous >= 0),
  source         text not null default 'garmin' check (source in ('garmin')),
  synced_at      timestamptz not null default now(),
  primary key (user_id, activity_date)
);

-- Individual workouts (runs, swims, strength…). external_id = Garmin activityId.
create table public.activities (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  source         text not null default 'garmin' check (source in ('garmin')),
  external_id    text not null,
  activity_date  date not null,                -- local calendar date of the start
  started_at     timestamptz,
  name           text not null,
  activity_type  text,                         -- e.g. lap_swimming, strength_training
  duration_s     integer check (duration_s >= 0),
  kcal           integer check (kcal >= 0),    -- total for the activity, as Garmin reports it
  synced_at      timestamptz not null default now(),
  unique (user_id, source, external_id)
);
create index activities_user_date_idx on public.activities (user_id, activity_date);

alter table public.daily_activity enable row level security;
alter table public.activities     enable row level security;

create policy "daily_activity: select own" on public.daily_activity
  for select to authenticated using (user_id = (select auth.uid()));
create policy "daily_activity: insert own" on public.daily_activity
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "daily_activity: update own" on public.daily_activity
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "activities: select own" on public.activities
  for select to authenticated using (user_id = (select auth.uid()));
create policy "activities: insert own" on public.activities
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "activities: update own" on public.activities
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "activities: delete own" on public.activities
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.daily_activity, public.activities from anon;
grant select, insert, update on public.daily_activity to authenticated;
grant select, insert, update, delete on public.activities to authenticated;
