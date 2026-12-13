-- Run immediately after tests/045_accountable.sql, never against a real Supabase.
\set ON_ERROR_STOP on
do $$ begin
  if current_database()<>'accountable_045_test' or to_regclass('public.profiles') is not null
    or (select count(*) from public.ac_reports where title='sentinel')<>1 then raise exception 'Requires disposable 045 fixture'; end if;
end $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create table public.profiles(id uuid primary key, approved boolean not null);
grant usage on schema auth,storage to authenticated;
grant select,insert on storage.objects to authenticated;
\ir ../migrations/046_accountable_actions.sql
-- New functions and the independent restrictive Storage policy must not invalidate adoption.
set accountable.require_existing = 'on';
\ir ../migrations/045_accountable.sql

begin;
insert into auth.users values ('10000000-0000-0000-0000-000000000002');
insert into public.profiles select id,true from auth.users;
set local test.uid='10000000-0000-0000-0000-000000000002';
set local role authenticated;
insert into public.ac_reports(id,title,starts) values ('20000000-0000-0000-0000-000000000002','Trip',current_date);
do $$
declare r uuid:='20000000-0000-0000-0000-000000000002'; eid uuid:=gen_random_uuid(); a uuid; card uuid; got uuid;
begin
  got:=public.ac_add_cash(r,eid,null,'Wallet','USD',123,current_date,'note');
  if got<>eid then raise exception 'wrong receipt'; end if;
  perform public.ac_add_cash(r,eid,null,'Wallet','USD',123,current_date,'note');
  select id into strict a from public.ac_accounts where report_id=r and kind='cash' and last4 is null;
  perform public.ac_add_cash(r,gen_random_uuid(),a,null,'USD',1,current_date,'');
  perform public.ac_add_cash(r,gen_random_uuid(),null,'Wallet','USD',1,current_date,'');
  begin
    perform public.ac_add_cash(r,eid,null,'Another wallet','USD',123,current_date,'note');
    raise exception using errcode='ZX001',message='mismatched retry accepted';
  exception when raise_exception then null; end;
  begin
    perform public.ac_add_cash(r,gen_random_uuid(),null,'Wallet','XXX',1,current_date,'');
    raise exception 'invalid currency accepted';
  exception when check_violation then null; end;
  begin
    perform public.ac_add_cash(r,gen_random_uuid(),null,'12-345','USD',1,current_date,'');
    raise exception using errcode='ZX001',message='invalid title accepted';
  exception when raise_exception then null; end;
  begin
    perform public.ac_add_cash(r,gen_random_uuid(),null,'Wallet','USD',0,current_date,'');
    raise exception using errcode='ZX001',message='invalid amount accepted';
  exception when raise_exception then null; end;
  if (select count(*) from public.ac_entries where report_id=r)<>3 or (select count(*) from public.ac_accounts where report_id=r)<>1 then
    raise exception 'cash duplicated or partial write'; end if;
  insert into public.ac_accounts(report_id,title,kind,currency,last4) values(r,'Card','card','JPY','0027') returning id into card;
  begin
    perform public.ac_add_cash(r,gen_random_uuid(),card,null,'JPY',10,current_date,'');
    raise exception using errcode='ZX001',message='cash accepted a card';
  exception when raise_exception then null; end;
  insert into public.ac_entries(report_id,dated,kind,account_id,currency,amount,other_id,other_currency,received)
    values(r,current_date,'move',a,'USD',10,card,'JPY',100);
  begin
    perform public.ac_add_cash(r,gen_random_uuid(),'30000000-0000-0000-0000-000000000001',null,'USD',1,current_date,'');
    raise exception using errcode='ZX001',message='foreign account accepted';
  exception when raise_exception then null; end;
  begin
    perform public.ac_delete_report(r,'wrong',false);
    raise exception using errcode='ZX001',message='wrong title accepted';
  exception when raise_exception then null; end;
  perform public.ac_delete_report(r,'Trip',true);
  got:=public.ac_delete_report(r,'Trip',false);
  if got is distinct from r then raise exception 'wrong delete receipt'; end if;
  if exists(select from public.ac_reports where id=r) or exists(select from public.ac_entries where report_id=r)
    or exists(select from public.ac_accounts where report_id=r) then raise exception 'incomplete deletion'; end if;
  begin
    perform public.ac_delete_report(r,'Trip',false);
    raise exception using errcode='ZX001',message='missing row accepted';
  exception when raise_exception then null; end;
  begin
    perform public.ac_delete_report('20000000-0000-0000-0000-000000000001','sentinel',false);
    raise exception using errcode='ZX001',message='foreign delete accepted';
  exception when raise_exception then null; end;
  begin
    perform public.ac_add_cash('20000000-0000-0000-0000-000000000001',gen_random_uuid(),null,'Wallet','USD',1,current_date,'');
    raise exception using errcode='ZX001',message='foreign report accepted';
  exception when raise_exception then null; end;
end $$;
reset role;
set local test.uid='10000000-0000-0000-0000-000000000001';
set local role authenticated;
do $$ declare e uuid; begin
  select id into strict e from public.ac_entries;
  insert into storage.objects values(gen_random_uuid(),'ac-receipts',auth.uid()||'/'||e||'/'||gen_random_uuid()||'.png');
  begin
    perform public.ac_delete_report('20000000-0000-0000-0000-000000000001','sentinel',false);
    raise exception using errcode='ZX001',message='delete with receipts accepted';
  exception when raise_exception then if sqlerrm not like 'Остались вложения%' then raise; end if; end;
end $$;
reset role;
update public.profiles set approved=false where id=auth.uid();
set local role authenticated;
do $$ begin
  begin
    perform public.ac_delete_report('20000000-0000-0000-0000-000000000001','sentinel',true);
    raise exception using errcode='ZX001',message='unapproved preflight accepted';
  exception when raise_exception then null; end;
  begin
    perform public.ac_add_cash('20000000-0000-0000-0000-000000000001',gen_random_uuid(),null,'Wallet','USD',1,current_date,'');
    raise exception using errcode='ZX001',message='unapproved cash accepted';
  exception when raise_exception then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform public.ac_delete_report(null,null,false); raise exception 'anon delete allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ac_add_cash(null,null,null,null,null,null,null,null); raise exception 'anon cash allowed';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
