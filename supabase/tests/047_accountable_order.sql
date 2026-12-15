-- Run immediately after tests/045_accountable.sql and 046_accountable_actions.sql, never against a real Supabase.
\set ON_ERROR_STOP on
do $$ begin
  if current_database()<>'accountable_045_test' or to_regclass('public.ac_entries') is null
    or to_regprocedure('public.ac_add_cash(uuid,uuid,uuid,text,text,bigint,date,text)') is null then
    raise exception 'Requires disposable 045 + 046 fixture';
  end if;
end $$;
\ir ../migrations/047_accountable_order.sql
set accountable.require_existing = 'on';
\ir ../migrations/045_accountable.sql
do $$ begin
  if not exists (select from information_schema.columns
    where table_schema='public' and table_name='ac_entries' and column_name='created_at'
      and data_type='timestamp with time zone' and is_nullable='NO') then raise exception 'created_at missing'; end if;
  if not exists (select from pg_index where indexrelid='public.ac_entries_report_created_idx'::regclass and indisvalid) then
    raise exception 'created index missing'; end if;
  if has_column_privilege('authenticated','public.ac_entries','created_at','UPDATE')
    or has_column_privilege('anon','public.ac_entries','created_at','SELECT')
    or not has_column_privilege('authenticated','public.ac_entries','created_at','SELECT') then
    raise exception 'unexpected created_at privileges'; end if;
  if not (select relrowsecurity from pg_class where oid='public.ac_entries'::regclass) then
    raise exception 'RLS lost'; end if;
end $$;
begin;
insert into public.profiles values ('10000000-0000-0000-0000-000000000001',true);
set local test.uid='10000000-0000-0000-0000-000000000001';
set local role authenticated;
insert into public.ac_entries(report_id,dated,kind,account_id,currency,amount)
  select report_id,current_date,'payment',id,currency,1 from public.ac_accounts limit 1;
do $$ begin
  if exists (select from public.ac_entries where created_at is null) then raise exception 'created_at default missing'; end if;
end $$;
rollback;
