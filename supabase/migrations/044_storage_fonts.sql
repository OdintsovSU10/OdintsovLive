-- 044: бакет fonts в Supabase Storage (контейнер supabase-storage, с 2026-12-01).
-- Таблицы storage.* создаёт сам storage-api при старте; эта миграция — после его первого запуска.
-- Бакет публичный: @font-face грузит файл без ключа. Писать и удалять — только в свою папку <uid>/.
-- anon прав не получает.

-- В этой БД схема storage создана без стандартных GRANT: даём только authenticated и service_role.
grant usage on schema storage to authenticated, service_role;
grant select on storage.buckets to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
grant all on storage.buckets, storage.objects to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fonts', 'fonts', true, 10485760, null)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

drop policy if exists "fonts: insert own folder" on storage.objects;
create policy "fonts: insert own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fonts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "fonts: read own" on storage.objects;
create policy "fonts: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'fonts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "fonts: delete own" on storage.objects;
create policy "fonts: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fonts' and (storage.foldername(name))[1] = auth.uid()::text);
