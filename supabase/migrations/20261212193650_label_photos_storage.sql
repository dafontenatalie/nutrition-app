-- Phase 3: private storage for nutrition-label photos.
-- Files live at label-photos/{user_id}/{uuid}.jpg; each user can only touch their own folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('label-photos', 'label-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "label-photos: select own" on storage.objects
  for select to authenticated
  using (bucket_id = 'label-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "label-photos: insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'label-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "label-photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'label-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
