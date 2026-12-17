-- Run immediately after tests/045, 046 and 047 (in that order), never against a real Supabase.
-- Applies 048/049 if missing, then 050 twice (idempotency). 045 is NOT replayed after 050:
-- adopt mode of 045 compares every policy on ac_* tables with its model and would report the extra fin_aal2_guard.
\set ON_ERROR_STOP on
do $$ begin
  if current_database()<>'accountable_045_test' or to_regclass('public.ac_entries') is null
    or to_regclass('public.profiles') is null
    or to_regprocedure('public.ac_add_cash(uuid,uuid,uuid,text,text,bigint,date,text)') is null then
    raise exception 'Requires disposable 045 + 046 + 047 fixture';
  end if;
end $$;
select to_regclass('public.pay_payments') is null as need048 \gset
\if :need048
  \ir ../migrations/048_subscription_payments.sql
\endif
select (select column_default from information_schema.columns
  where table_schema='public' and table_name='ac_entries' and column_name='created_at') not like '%clock_timestamp%' as need049 \gset
\if :need049
  \ir ../migrations/049_entries_created_at.sql
\endif

-- Claims as in real Supabase (see prod.sql): auth.uid() and auth.jwt() read request.jwt.claims.
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim',true),''),nullif(current_setting('request.jwt.claims',true),''))::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
    (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid $$;
grant usage on schema auth,storage to authenticated;
grant select,insert,delete on storage.objects to authenticated;

\ir ../migrations/050_finance_aal2.sql
\ir ../migrations/050_finance_aal2.sql

begin;
-- Fixture as superuser (bypasses RLS): user U with approved profile, report, cash + USD card, entry, subscription, payment, files.
insert into auth.users values ('10000000-0000-0000-0000-000000000050');
insert into public.profiles values ('10000000-0000-0000-0000-000000000050',true);
insert into public.ac_reports(id,owner,title,starts) values
  ('20000000-0000-0000-0000-000000000050','10000000-0000-0000-0000-000000000050','R50',current_date),
  ('20000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000050','R51',current_date);
insert into public.ac_accounts(id,owner,report_id,title,kind,currency,last4) values
  ('30000000-0000-0000-0000-000000000050','10000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000050','Cash','cash','USD',null),
  ('30000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000050','Card','card','USD','0050');
insert into public.ac_entries(id,owner,report_id,dated,kind,account_id,currency,amount) values
  ('40000000-0000-0000-0000-000000000050','10000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000050',current_date,'issue','30000000-0000-0000-0000-000000000050','USD',500),
  ('40000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000050',current_date,'payment','30000000-0000-0000-0000-000000000051','USD',5);
insert into public.pay_subscriptions(id,owner,report_id,account_id,email,service,amount_cents,period,next_payment) values
  ('50000000-0000-0000-0000-000000000050','10000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000050','30000000-0000-0000-0000-000000000051','a@b.c','Svc',5,'monthly',current_date);
insert into public.pay_payments(owner,subscription_id,report_id,account_id,service,email,period,paid_at,amount_cents,entry_id) values
  ('10000000-0000-0000-0000-000000000050','50000000-0000-0000-0000-000000000050','20000000-0000-0000-0000-000000000050','30000000-0000-0000-0000-000000000051','Svc','a@b.c','monthly',current_date,5,'40000000-0000-0000-0000-000000000051');
insert into storage.objects values
  (gen_random_uuid(),'ac-receipts','10000000-0000-0000-0000-000000000050/40000000-0000-0000-0000-000000000050/60000000-0000-0000-0000-000000000050.png'),
  (gen_random_uuid(),'fonts','font-050.woff2');

-- aal1 and claims without aal: tables look empty, writes are rejected, RPC fails with the helper's 42501.
do $$
declare c text; n bigint; claims text; r uuid:='20000000-0000-0000-0000-000000000050';
begin
  foreach claims in array array[
    '{"sub":"10000000-0000-0000-0000-000000000050","role":"authenticated","aal":"aal1"}',
    '{"sub":"10000000-0000-0000-0000-000000000050","role":"authenticated"}'] loop
    perform set_config('request.jwt.claims',claims,true);
    set local role authenticated;
    foreach c in array array['ac_reports','ac_accounts','ac_entries','pay_subscriptions','pay_payments'] loop
      execute format('select count(*) from public.%I',c) into n;
      if n<>0 then raise exception '% visible without aal2 (%), claims %',c,n,claims; end if;
    end loop;
    begin
      insert into public.ac_reports(title,starts) values ('x',current_date);
      raise exception using errcode='ZX001',message='insert accepted without aal2';
    exception when insufficient_privilege then null; end;
    update public.pay_subscriptions set note='hack'; get diagnostics n = row_count;
    if n<>0 then raise exception 'subscription update touched % rows without aal2',n; end if;
    delete from public.pay_subscriptions; get diagnostics n = row_count;
    if n<>0 then raise exception 'subscription delete touched % rows without aal2',n; end if;
    update public.ac_entries set note='hack'; get diagnostics n = row_count;
    if n<>0 then raise exception 'update touched % rows without aal2',n; end if;
    delete from public.ac_entries; get diagnostics n = row_count;
    if n<>0 then raise exception 'delete touched % rows without aal2',n; end if;
    begin
      perform public.ac_add_cash(r,gen_random_uuid(),null,'Wallet','USD',1,current_date,'');
      raise exception using errcode='ZX001',message='ac_add_cash accepted without aal2';
    exception when insufficient_privilege then
      if sqlerrm<>'Нужна двухфакторная аутентификация' then raise; end if; end;
    begin
      perform public.ac_delete_report('20000000-0000-0000-0000-000000000051','R51',true);
      raise exception using errcode='ZX001',message='ac_delete_report accepted without aal2';
    exception when insufficient_privilege then
      if sqlerrm<>'Нужна двухфакторная аутентификация' then raise; end if; end;
    begin
      perform public.pay_make_payment('50000000-0000-0000-0000-000000000050',gen_random_uuid(),null,current_date,5,0,'');
      raise exception using errcode='ZX001',message='pay_make_payment accepted without aal2';
    exception when insufficient_privilege then
      if sqlerrm<>'Нужна двухфакторная аутентификация' then raise; end if; end;
    -- Storage: ac-receipts hidden and not writable, other buckets unaffected.
    select count(*) into n from storage.objects where bucket_id='ac-receipts';
    if n<>0 then raise exception 'receipts visible without aal2'; end if;
    select count(*) into n from storage.objects where bucket_id='fonts';
    if n<>1 then raise exception 'fonts bucket affected by aal2 policy'; end if;
    begin
      insert into storage.objects values (gen_random_uuid(),'ac-receipts',
        '10000000-0000-0000-0000-000000000050/40000000-0000-0000-0000-000000000050/60000000-0000-0000-0000-000000000051.png');
      raise exception using errcode='ZX001',message='receipt upload accepted without aal2';
    exception when insufficient_privilege then null; end;
    reset role;
  end loop;
end $$;

-- aal2 with the same sub: everything works as before 050.
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000050","role":"authenticated","aal":"aal2"}',true);
set local role authenticated;
do $$
declare n bigint; r uuid:='20000000-0000-0000-0000-000000000050'; got uuid; eid uuid:=gen_random_uuid(); c text;
begin
  foreach c in array array['ac_reports','ac_accounts','ac_entries','pay_subscriptions','pay_payments'] loop
    execute format('select count(*) from public.%I',c) into n;
    if n=0 then raise exception '% empty with aal2',c; end if;
  end loop;
  insert into public.ac_reports(id,title,starts) values ('20000000-0000-0000-0000-000000000052','R52',current_date);
  insert into public.pay_subscriptions(report_id,account_id,email,service,amount_cents,period)
    values (r,'30000000-0000-0000-0000-000000000051','a@b.c','S2',1,'once');
  got:=public.ac_add_cash(r,eid,null,'Wallet','USD',7,current_date,'n');
  if got<>eid then raise exception 'ac_add_cash wrong receipt'; end if;
  got:=public.pay_make_payment('50000000-0000-0000-0000-000000000050',gen_random_uuid(),null,current_date,5,0,'');
  if got is null or (select count(*) from public.pay_payments)<>2 then raise exception 'pay_make_payment did not record payment'; end if;
  got:=public.ac_delete_report('20000000-0000-0000-0000-000000000052','R52',false);
  if got<>'20000000-0000-0000-0000-000000000052' or exists(select from public.ac_reports where id=got) then
    raise exception 'ac_delete_report failed with aal2'; end if;
  select count(*) into n from storage.objects where bucket_id='ac-receipts';
  if n<>1 then raise exception 'receipts not visible with aal2'; end if;
  insert into storage.objects values (gen_random_uuid(),'ac-receipts',
    '10000000-0000-0000-0000-000000000050/40000000-0000-0000-0000-000000000050/60000000-0000-0000-0000-000000000052.png');
  delete from storage.objects where name like '%60000000-0000-0000-0000-000000000052.png';
  get diagnostics n = row_count;
  if n<>1 then raise exception 'receipt delete failed with aal2'; end if;
end $$;
reset role;

-- aal2 of another user: owner policies are intact, nothing foreign is visible.
select set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
set local role authenticated;
do $$
declare n bigint;
begin
  select count(*) into n from public.ac_reports where owner='10000000-0000-0000-0000-000000000050';
  if n<>0 then raise exception 'foreign reports visible with aal2'; end if;
  select count(*) into n from public.pay_payments;
  if n<>0 then raise exception 'foreign payments visible with aal2'; end if;
  begin
    perform public.pay_make_payment('50000000-0000-0000-0000-000000000050',gen_random_uuid(),null,current_date,5,0,'');
    raise exception using errcode='ZX001',message='foreign payment accepted';
  exception when raise_exception then if sqlstate='ZX001' then raise; end if; end;
end $$;
reset role;

-- anon: no execute on RPC or helper (no rights granted by 050).
set local role anon;
do $$ begin
  begin perform public.fin_require_aal2(); raise exception using errcode='ZX001',message='anon helper allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.pay_make_payment(null,null,null,null,null,null,null); raise exception using errcode='ZX001',message='anon pay allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.ac_add_cash(null,null,null,null,null,null,null,null); raise exception using errcode='ZX001',message='anon cash allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
