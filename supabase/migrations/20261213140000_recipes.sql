-- Library: recipes. A recipe is a food (so it shows up in Add food like any saved food)
-- whose per-100 g values are the sum of its ingredients. The app recalculates them on save.

alter table public.foods
  add column kind text not null default 'product' check (kind in ('product', 'recipe'));

create table public.recipe_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id     uuid not null,
  ingredient_id uuid not null,
  grams         numeric(7, 1) not null check (grams > 0 and grams < 100000),
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  check (recipe_id <> ingredient_id),
  -- both ends must belong to the same user
  foreign key (recipe_id, user_id) references public.foods (id, user_id) on delete cascade,
  -- a food used in a recipe can't be deleted until it is removed from the recipe
  foreign key (ingredient_id, user_id) references public.foods (id, user_id) on delete restrict
);

create index recipe_items_recipe_idx on public.recipe_items (user_id, recipe_id, position);
create index recipe_items_ingredient_idx on public.recipe_items (ingredient_id);

alter table public.recipe_items enable row level security;

create policy "recipe_items: select own" on public.recipe_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "recipe_items: insert own" on public.recipe_items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "recipe_items: update own" on public.recipe_items
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "recipe_items: delete own" on public.recipe_items
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.recipe_items to authenticated;
