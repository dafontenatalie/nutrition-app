-- Per-meal targets, attached to a dated daily target (so they share its history).
-- Additive only: one new table. A daily target without meal rows simply has no per-meal targets.
create table public.daily_target_meals (
  target_id  uuid not null references public.daily_targets (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  meal       public.meal_slot not null,
  kcal       integer not null check (kcal >= 0 and kcal < 10000),
  protein_g  numeric(6, 1) not null check (protein_g >= 0 and protein_g < 1000),
  carbs_g    numeric(6, 1) not null check (carbs_g >= 0 and carbs_g < 1000),
  fat_g      numeric(6, 1) not null check (fat_g >= 0 and fat_g < 1000),
  primary key (target_id, meal)
);
create index daily_target_meals_user_idx on public.daily_target_meals (user_id);

alter table public.daily_target_meals enable row level security;

create policy "daily_target_meals: select own" on public.daily_target_meals
  for select to authenticated using (user_id = (select auth.uid()));
-- Like daily_targets: append-only from the app (insert with a new target, never edit history).
create policy "daily_target_meals: insert own" on public.daily_target_meals
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.daily_targets t where t.id = target_id and t.user_id = (select auth.uid()))
  );

revoke all on public.daily_target_meals from anon;
grant select, insert on public.daily_target_meals to authenticated;
