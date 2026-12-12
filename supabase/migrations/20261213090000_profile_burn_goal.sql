-- Burn goal (kcal/day) for the "Burned" bar on Today. Reference only: it never changes food targets.
-- Additive and nullable; existing rows and policies are untouched ("profiles: update own" already covers it).
alter table public.profiles
  add column burn_goal_kcal integer
  check (burn_goal_kcal is null or (burn_goal_kcal between 500 and 10000));

comment on column public.profiles.burn_goal_kcal is 'Daily burn goal shown on Today; informational, never adjusts targets.';
