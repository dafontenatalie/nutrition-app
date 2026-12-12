-- Phase 1: profiles, daily_targets, foods, food_logs.
-- Every table carries user_id and is protected by RLS (user_id = auth.uid()).
-- Never edit this file after it has been applied: add a new migration instead.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.meal_slot as enum (
  'breakfast', 'morning_snack', 'lunch', 'dessert', 'afternoon_snack', 'dinner'
);

create type public.food_source as enum ('manual', 'label_photo', 'url', 'ai_estimate', 'import');

create type public.log_source as enum ('manual', 'chat', 'photo', 'url', 'import');

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per user, created automatically on sign-up
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  diet         text not null default 'pescatarian',
  timezone     text not null default 'Europe/Madrid',
  locale       text not null default 'es-ES',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- daily_targets: append-only, effective-dated.
-- The target for day D is the newest row with effective_from <= D
-- (ties broken by created_at), so past days keep the target that applied then.
-- ---------------------------------------------------------------------------
create table public.daily_targets (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  effective_from date not null,
  kcal           integer not null check (kcal > 0 and kcal < 10000),
  protein_g      numeric(6, 1) not null check (protein_g >= 0 and protein_g < 1000),
  carbs_g        numeric(6, 1) not null check (carbs_g >= 0 and carbs_g < 1000),
  fat_g          numeric(6, 1) not null check (fat_g >= 0 and fat_g < 1000),
  notes          text,
  created_at     timestamptz not null default now()
);

create index daily_targets_user_date_idx
  on public.daily_targets (user_id, effective_from desc, created_at desc);

-- ---------------------------------------------------------------------------
-- foods: the user's personal library, nutrition values per 100 g
-- ---------------------------------------------------------------------------
create table public.foods (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (length(btrim(name)) between 1 and 200),
  brand            text,
  kcal_100g        numeric(6, 1) not null check (kcal_100g between 0 and 1000),
  protein_100g     numeric(5, 1) not null check (protein_100g between 0 and 100),
  carbs_100g       numeric(5, 1) not null check (carbs_100g between 0 and 100),
  fat_100g         numeric(5, 1) not null check (fat_100g between 0 and 100),
  fiber_100g       numeric(5, 1) check (fiber_100g between 0 and 100),
  sugar_100g       numeric(5, 1) check (sugar_100g between 0 and 100),
  salt_100g        numeric(5, 2) check (salt_100g between 0 and 100),
  default_grams    numeric(7, 1) check (default_grams > 0),
  source           public.food_source not null default 'manual',
  source_url       text,
  label_image_path text,
  verified         boolean not null default false,
  use_count        integer not null default 0,
  last_used_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- lets food_logs reference (id, user_id) so a log can never point at another user's food
  unique (id, user_id)
);

-- one entry per name (case-insensitive) per brand per user, to keep search clean
create unique index foods_user_name_brand_key
  on public.foods (user_id, lower(btrim(name)), lower(coalesce(btrim(brand), '')));

create index foods_user_recent_idx on public.foods (user_id, last_used_at desc nulls last);

create trigger foods_updated_at
  before update on public.foods
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- food_logs: what was eaten. Macros are calculated in app code and stored as a
-- snapshot, together with the per-100 g values used, so later edits to the
-- food never rewrite history.
-- ---------------------------------------------------------------------------
create table public.food_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date     date not null,
  meal         public.meal_slot not null,
  food_id      uuid,
  label        text not null check (length(btrim(label)) between 1 and 200),
  grams        numeric(7, 1) check (grams > 0 and grams < 100000),
  kcal_100g    numeric(6, 1) check (kcal_100g between 0 and 1000),
  protein_100g numeric(5, 1) check (protein_100g between 0 and 100),
  carbs_100g   numeric(5, 1) check (carbs_100g between 0 and 100),
  fat_100g     numeric(5, 1) check (fat_100g between 0 and 100),
  kcal         numeric(7, 1) not null check (kcal >= 0),
  protein_g    numeric(6, 1) not null check (protein_g >= 0),
  carbs_g      numeric(6, 1) not null check (carbs_g >= 0),
  fat_g        numeric(6, 1) not null check (fat_g >= 0),
  source       public.log_source not null default 'manual',
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (food_id, user_id) references public.foods (id, user_id)
    on delete set null (food_id)
);

create index food_logs_user_date_idx on public.food_logs (user_id, log_date);
create index food_logs_food_idx on public.food_logs (food_id);

create trigger food_logs_updated_at
  before update on public.food_logs
  for each row execute function public.set_updated_at();

-- bump the food's recency/frequency so search shows recently used foods first
create function public.touch_food_usage()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.food_id is not null then
    update public.foods
       set use_count = use_count + 1,
           last_used_at = now(),
           default_grams = coalesce(new.grams, default_grams)
     where id = new.food_id
       and user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger food_logs_touch_food
  after insert on public.food_logs
  for each row execute function public.touch_food_usage();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.daily_targets enable row level security;
alter table public.foods         enable row level security;
alter table public.food_logs     enable row level security;

-- profiles: read + update own row (insert happens via the sign-up trigger)
create policy "profiles: select own" on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- daily_targets: append-only from the app (read + insert own rows)
create policy "daily_targets: select own" on public.daily_targets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "daily_targets: insert own" on public.daily_targets
  for insert to authenticated with check (user_id = (select auth.uid()));

-- foods + food_logs: full CRUD on own rows
create policy "foods: select own" on public.foods
  for select to authenticated using (user_id = (select auth.uid()));
create policy "foods: insert own" on public.foods
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "foods: update own" on public.foods
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "foods: delete own" on public.foods
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "food_logs: select own" on public.food_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "food_logs: insert own" on public.food_logs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "food_logs: update own" on public.food_logs
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "food_logs: delete own" on public.food_logs
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants: signed-in users only; anonymous visitors get nothing
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.daily_targets, public.foods, public.food_logs from anon;
grant select, update on public.profiles to authenticated;
grant select, insert on public.daily_targets to authenticated;
grant select, insert, update, delete on public.foods to authenticated;
grant select, insert, update, delete on public.food_logs to authenticated;
