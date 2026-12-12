-- Phase 3 (free version): barcode scanning + Open Food Facts lookup.

alter type public.food_source add value if not exists 'open_food_facts';
alter type public.log_source add value if not exists 'barcode';
alter type public.log_source add value if not exists 'food_db';

alter table public.foods
  add column barcode text check (barcode ~ '^[0-9]{6,14}$');

-- one food per barcode per user, so a re-scan finds your saved food first
create unique index foods_user_barcode_key on public.foods (user_id, barcode) where barcode is not null;
