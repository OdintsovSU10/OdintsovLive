begin;
set local lock_timeout = '5s';
-- Fail installation if this function owner cannot inspect unfiltered Storage metadata.
set local row_security = off;
do $$ begin perform 1 from storage.objects limit 0; end $$;

create function public.ac_add_cash(p_report uuid, p_entry uuid, p_account uuid, p_title text,
  p_currency text, p_amount bigint, p_dated date, p_note text) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  u uuid := auth.uid();
  a uuid;
  title_input text := btrim(p_title);
  prior public.ac_entries%rowtype;
begin
  perform 1 from public.ac_reports r where r.id=p_report and r.owner=u
    and exists (select from public.profiles where id=u and approved) for update of r;
  if not found then raise exception 'Отчёт недоступен'; end if;
  if p_entry is null or p_amount is null or p_amount not between 1 and 999999999999999
    or p_dated is null or p_note is null or p_currency is null then raise exception 'Некорректное поступление'; end if;

  if p_account is null then
    if title_input is null or length(title_input) not between 1 and 100 or regexp_replace(title_input,'[^0-9]','','g') ~ '[0-9]{5}' then
      raise exception 'Проверьте название наличного счёта';
    end if;
    -- Scalar subquery fails closed for ambiguous legacy names; choose an explicit id instead.
    a := (select id from public.ac_accounts where owner=u and report_id=p_report and kind='cash'
      and currency=p_currency and btrim(title)=title_input);
    if a is null then
      -- 045 enforces the currency allowlist, title constraints and null cash last4.
      insert into public.ac_accounts(owner,report_id,title,kind,currency) values (u,p_report,title_input,'cash',p_currency) returning id into a;
    end if;
  else
    select id into a from public.ac_accounts where id=p_account and owner=u and report_id=p_report and kind='cash' and currency=p_currency;
    if not found or p_title is not null then raise exception 'Наличный счёт недоступен'; end if;
  end if;
  select * into prior from public.ac_entries where owner=u and report_id=p_report and id=p_entry for update;
  if found then
    if (prior.kind,prior.account_id,prior.amount,prior.dated,prior.note) is distinct from ('issue'::text,a,p_amount,p_dated,p_note) then
      raise exception 'Эта операция уже записана с другими данными. Проверьте журнал';
    end if;
  else
    insert into public.ac_entries(id,owner,report_id,kind,account_id,currency,amount,dated,note)
      values (p_entry,u,p_report,'issue',a,p_currency,p_amount,p_dated,p_note);
  end if;
  return p_entry;
end $$;

-- Serialize a concurrent authenticated upload with the final deletion check.
-- Leave 045's path/owner policies intact. Invalid paths need no UUID cast.
create function public.ac_lock_receipt_entry(object_name text) returns boolean
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
  perform 1 from public.ac_entries where owner=auth.uid() and id::text=split_part(object_name,'/',2) for key share;
  return found;
end $$;
create policy ac_storage_live_entry on storage.objects as restrictive for insert to authenticated
  with check (case when bucket_id='ac-receipts' then public.ac_lock_receipt_entry(name) else true end);

create function public.ac_delete_report(p_report uuid, p_title text, p_check_only boolean) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp set row_security = off as $$
declare u uuid := auth.uid(); removed uuid;
begin
  perform 1 from public.ac_reports r where r.owner=u and r.id=p_report and r.title=p_title
    and exists (select from public.profiles where id=u and approved) for update of r;
  if not found then raise exception 'Отчёт недоступен или название не совпадает'; end if;
  if p_check_only is not false then return p_report; end if;
  -- Block new accounts, entries (FK key-share) and uploads before inspecting Storage metadata.
  perform 1 from public.ac_accounts where owner=u and report_id=p_report order by id for update;
  perform 1 from public.ac_entries where owner=u and report_id=p_report order by id for update;
  if exists (select from storage.objects o join public.ac_entries e on e.id::text=split_part(o.name,'/',2)
    where e.report_id=p_report and e.owner=u and o.bucket_id='ac-receipts' and split_part(o.name,'/',1)=u::text) then
    raise exception 'Остались вложения. Удалите их через Storage и повторите';
  end if;
  -- Remove both legs of moves before cascading the report's accounts.
  delete from public.ac_entries where owner=u and report_id=p_report;
  delete from public.ac_reports where owner=u and id=p_report and title=p_title returning id into strict removed;
  return removed;
end $$;

revoke all on function public.ac_add_cash(uuid,uuid,uuid,text,text,bigint,date,text),
  public.ac_delete_report(uuid,text,boolean), public.ac_lock_receipt_entry(text) from public, anon, authenticated;
do $$ begin
  if to_regrole('service_role') is not null then
    revoke all on function public.ac_add_cash(uuid,uuid,uuid,text,text,bigint,date,text),
      public.ac_delete_report(uuid,text,boolean), public.ac_lock_receipt_entry(text) from service_role;
  end if;
end $$;
grant execute on function public.ac_add_cash(uuid,uuid,uuid,text,text,bigint,date,text),
  public.ac_delete_report(uuid,text,boolean), public.ac_lock_receipt_entry(text) to authenticated;
commit;
