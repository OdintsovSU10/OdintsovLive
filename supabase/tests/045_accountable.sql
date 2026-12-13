-- Disposable PostgreSQL fixture only; requires pre-existing anon and authenticated roles.
\set ON_ERROR_STOP on
do $$ begin
  if current_database() <> 'accountable_045_test' or to_regnamespace('auth') is not null
    or to_regnamespace('storage') is not null or to_regclass('public.ac_reports') is not null then
    raise exception 'Requires a fresh disposable accountable_045_test database';
  end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key,bucket_id text,name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
create policy unrelated on storage.objects for select using (bucket_id='fonts');
\ir ../migrations/045_accountable.sql
insert into auth.users values ('10000000-0000-0000-0000-000000000001');
insert into public.ac_reports(id,owner,title,starts) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','sentinel',current_date);
insert into public.ac_accounts(id,owner,report_id,title,kind,currency) select '30000000-0000-0000-0000-000000000001',owner,id,'cash','cash','USD' from public.ac_reports;
insert into public.ac_entries(owner,report_id,dated,kind,account_id,currency,amount) select owner,report_id,current_date,'issue',id,currency,123 from public.ac_accounts;
insert into storage.objects select gen_random_uuid(),'ac-receipts',owner||'/'||id||'/'||gen_random_uuid()||'.png' from public.ac_entries;
create temporary view ac_test_state as
  select array(select c.oid from pg_class c where relnamespace='public'::regnamespace and relname like 'ac\_%' order by c.oid) as relations,
    array(select p.oid from pg_policy p where polrelid in ('storage.objects'::regclass,'public.ac_reports'::regclass,'public.ac_accounts'::regclass,'public.ac_entries'::regclass) order by p.oid) as policies,
    (select jsonb_agg(r) from public.ac_reports r) as reports,(select jsonb_agg(a) from public.ac_accounts a) as accounts,
    (select jsonb_agg(e) from public.ac_entries e) as entries,(select jsonb_agg(b) from storage.buckets b) as buckets,
    (select jsonb_agg(o) from storage.objects o) as objects;
create temporary table before_adopt as select * from ac_test_state;
set accountable.require_existing = 'on';
\ir ../migrations/045_accountable.sql
do $$ begin
  if exists (select * from before_adopt except select * from ac_test_state) then
    raise exception 'Adoption changed OIDs or contents';
  end if;
end $$;
