-- Burn goals that step up every week (total and active kcal/day). Reference only: food targets never change.
-- Additive: one new table. profiles.burn_goal_kcal is left in place (no longer read by the app).
--
-- A plan starts on a Monday. The goal for any date is
--   base + step × (whole weeks since starts_on), capped at max (if set),
-- using the latest plan that started on or before that date. Adjusting in the app saves a plan
-- for the current week, so past weeks keep the goals they had.
create table public.burn_plans (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  starts_on         date not null check (extract(isodow from starts_on) = 1), -- a Monday
  total_kcal        integer not null check (total_kcal between 500 and 10000),
  active_kcal       integer not null check (active_kcal between 0 and 5000),
  total_step_kcal   integer not null default 0 check (total_step_kcal between 0 and 500),
  active_step_kcal  integer not null default 0 check (active_step_kcal between 0 and 500),
  total_max_kcal    integer check (total_max_kcal is null or total_max_kcal between 500 and 10000),
  active_max_kcal   integer check (active_max_kcal is null or active_max_kcal between 0 and 5000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, starts_on)
);

alter table public.burn_plans enable row level security;

create policy "burn_plans: select own" on public.burn_plans
  for select to authenticated using (user_id = (select auth.uid()));
create policy "burn_plans: insert own" on public.burn_plans
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "burn_plans: update own" on public.burn_plans
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- No delete policy: history stays.

comment on table public.burn_plans is 'Weekly-increasing burn goals (total/active kcal per day); informational, never adjusts food targets.';
