-- Подотчёт и Оплаты: доступ только сессии с двухфакторной аутентификацией (JWT aal = 'aal2').
-- Фронт ходит в Supabase напрямую, поэтому проверка живёт в БД: restrictive-политики RLS
-- (AND к существующим permissive-политикам владельца) и проверка в RPC (security definer).
-- Идемпотентна. service_role обходит RLS (серверные задачи); anon права не получает.
begin;
set local search_path = pg_catalog, public, extensions, pg_temp;
set local lock_timeout = '5s';

-- Хелпер: единая проверка aal2. Security invoker: читает claims текущего запроса.
-- Отдельно вызывать из клиента не нужно, поэтому execute только у владельца.
create or replace function public.fin_require_aal2() returns void
language plpgsql stable security invoker set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(auth.jwt()->>'aal','') <> 'aal2' then
    raise exception 'Нужна двухфакторная аутентификация' using errcode = '42501';
  end if;
end $$;
revoke all on function public.fin_require_aal2() from public, anon, authenticated;

-- Таблицы ac_* / pay_* (045, 048): restrictive-политика for all.
do $migration$
declare t text; n integer := 0;
begin
  foreach t in array array['ac_reports','ac_accounts','ac_entries','pay_subscriptions','pay_payments'] loop
    if to_regclass('public.'||t) is null then
      raise exception 'Нет таблицы public.% (применяйте после 045 и 048)', t;
    end if;
  end loop;
  for t in select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p')
      and (c.relname like 'ac\_%' or c.relname like 'pay\_%') order by c.relname loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists fin_aal2_guard on public.%I', t);
    execute format($ddl$create policy fin_aal2_guard on public.%I as restrictive for all to authenticated
      using ((select auth.jwt()->>'aal') = 'aal2') with check ((select auth.jwt()->>'aal') = 'aal2')$ddl$, t);
    n := n + 1;
  end loop;
  raise notice 'fin_aal2_guard: политик на таблицах %', n;
end $migration$;

-- Storage: бакет ac-receipts. Другие бакеты условием не затрагиваются.
drop policy if exists ac_storage_aal2 on storage.objects;
create policy ac_storage_aal2 on storage.objects as restrictive for all to public
  using (bucket_id <> 'ac-receipts' or (select auth.jwt()->>'aal') = 'aal2')
  with check (bucket_id <> 'ac-receipts' or (select auth.jwt()->>'aal') = 'aal2');

-- RPC (security definer, execute у authenticated). Тела — из последних версий (046, 048;
-- 047 и 049 функции не переопределяли), добавлена только проверка первой строкой.
-- create or replace сохраняет владельца и grant/revoke; set-параметры повторены явно.
create or replace function public.ac_add_cash(p_report uuid, p_entry uuid, p_account uuid, p_title text,
  p_currency text, p_amount bigint, p_dated date, p_note text) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  u uuid := auth.uid();
  a uuid;
  title_input text := btrim(p_title);
  prior public.ac_entries%rowtype;
begin
  perform public.fin_require_aal2();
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

create or replace function public.ac_delete_report(p_report uuid, p_title text, p_check_only boolean) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp set row_security = off as $$
declare u uuid := auth.uid(); removed uuid;
begin
  perform public.fin_require_aal2();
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

create or replace function public.pay_make_payment(
  p_subscription uuid,
  p_entry uuid,
  p_fee_entry uuid,
  p_paid_at date,
  p_amount bigint,
  p_fee bigint,
  p_note text
) returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off as $$
declare
  u uuid := auth.uid();
  s public.pay_subscriptions%rowtype;
  clean_note text := btrim(coalesce(p_note, ''));
  payment_note text;
  next_date date;
begin
  perform public.fin_require_aal2();
  if u is null then
    raise exception 'Требуется вход';
  end if;
  perform 1 from public.profiles where id = u and approved;
  if not found then
    raise exception 'Профиль не одобрен';
  end if;
  if p_entry is null or p_paid_at is null
    or p_amount is null or p_amount not between 1 and 999999999999999
    or p_fee is null or p_fee not between 0 and 999999999999999
    or (p_fee > 0 and (p_fee_entry is null or p_fee_entry = p_entry)) then
    raise exception 'Некорректная оплата';
  end if;

  select * into s
  from public.pay_subscriptions
  where id = p_subscription and owner = u
  for update;
  if not found then
    raise exception 'Подписка недоступна';
  end if;
  if not s.active then
    raise exception 'Подписка отключена';
  end if;

  perform 1 from public.ac_accounts a
  where a.owner = u and a.report_id = s.report_id and a.id = s.account_id
    and a.currency = 'USD' and a.kind = 'card';
  if not found then
    raise exception 'Карта подписки недоступна';
  end if;

  if exists (select 1 from public.ac_entries where owner = u and id = p_entry) then
    if exists (select 1 from public.pay_payments where owner = u and entry_id = p_entry) then
      return p_entry;
    end if;
    raise exception 'Операция уже существует';
  end if;

  payment_note := btrim(
    s.service
    || case when btrim(s.plan) <> '' then ' ' || btrim(s.plan) else '' end
    || ' · ' || s.email
    || case when clean_note <> '' then ' · ' || clean_note else '' end
  );

  insert into public.ac_entries(id, owner, report_id, dated, kind, account_id, currency, amount, note)
  values (p_entry, u, s.report_id, p_paid_at, 'payment', s.account_id, 'USD', p_amount, payment_note);

  if p_fee > 0 then
    insert into public.ac_entries(id, owner, report_id, dated, kind, account_id, currency, amount, note)
    values (p_fee_entry, u, s.report_id, p_paid_at, 'fee', s.account_id, 'USD', p_fee, 'Комиссия · ' || payment_note);
  end if;

  insert into public.pay_payments(
    owner, subscription_id, report_id, account_id, currency, service, email, plan, period,
    paid_at, amount_cents, fee_cents, entry_id, fee_entry_id, note
  ) values (
    u, s.id, s.report_id, s.account_id, 'USD', s.service, s.email, s.plan, s.period,
    p_paid_at, p_amount, p_fee, p_entry, case when p_fee > 0 then p_fee_entry else null end, clean_note
  );

  next_date := case s.period
    when 'monthly' then (greatest(coalesce(s.next_payment, s.last_paid_at), p_paid_at) + interval '1 month')::date
    when 'yearly' then (greatest(coalesce(s.next_payment, s.last_paid_at), p_paid_at) + interval '1 year')::date
    else null
  end;

  update public.pay_subscriptions
  set last_paid_at = greatest(coalesce(last_paid_at, p_paid_at), p_paid_at),
      next_payment = next_date,
      updated_at = now()
  where id = s.id;

  return p_entry;
end $$;

-- Самопроверка по каталогу.
do $migration$
declare t text; f record; ok boolean;
begin
  -- Все таблицы ac_* / pay_*: restrictive for all to authenticated, условие aal2 в using и with check.
  for t in select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p')
      and (c.relname like 'ac\_%' or c.relname like 'pay\_%') loop
    if not exists (select from pg_policy p where p.polrelid = ('public.'||t)::regclass and p.polname = 'fin_aal2_guard'
      and not p.polpermissive and p.polcmd = '*'
      and p.polroles = array['authenticated'::regrole::oid]
      and pg_get_expr(p.polqual, p.polrelid) like '%aal%aal2%'
      and pg_get_expr(p.polwithcheck, p.polrelid) like '%aal%aal2%') then
      raise exception 'Нет политики fin_aal2_guard на public.%', t;
    end if;
    if not (select relrowsecurity from pg_class where oid = ('public.'||t)::regclass) then
      raise exception 'RLS выключена на public.%', t;
    end if;
  end loop;
  foreach t in array array['ac_reports','ac_accounts','ac_entries','pay_subscriptions','pay_payments'] loop
    if not exists (select from pg_policy where polrelid = ('public.'||t)::regclass and polname = 'fin_aal2_guard') then
      raise exception 'Нет политики fin_aal2_guard на public.%', t;
    end if;
  end loop;
  -- Storage.
  if not exists (select from pg_policy p where p.polrelid = 'storage.objects'::regclass and p.polname = 'ac_storage_aal2'
    and not p.polpermissive and p.polcmd = '*' and p.polroles = array[0::oid]
    and pg_get_expr(p.polqual, p.polrelid) like '%ac-receipts%aal2%'
    and pg_get_expr(p.polwithcheck, p.polrelid) like '%ac-receipts%aal2%') then
    raise exception 'Нет политики ac_storage_aal2 на storage.objects';
  end if;
  -- Все security definer функции ac_* / pay_* с execute у authenticated вызывают хелпер первой строкой.
  for f in select p.oid, p.proname, p.prosrc from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and (p.proname like 'ac\_%' or p.proname like 'pay\_%')
      and has_function_privilege('authenticated', p.oid, 'execute') loop
    if f.prosrc !~ 'begin\s+perform public\.fin_require_aal2\(\);' then
      raise exception 'Функция % не вызывает fin_require_aal2 первой строкой', f.proname;
    end if;
    if has_function_privilege('anon', f.oid, 'execute') then
      raise exception 'У anon есть execute на %', f.proname;
    end if;
  end loop;
  foreach t in array array['ac_add_cash','ac_delete_report','pay_make_payment'] loop
    select exists (select from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = t
      and p.prosecdef and p.prosrc ~ 'begin\s+perform public\.fin_require_aal2\(\);'
      and has_function_privilege('authenticated', p.oid, 'execute')) into ok;
    if not ok then raise exception 'Функция % не закрыта или недоступна authenticated', t; end if;
  end loop;
  if has_function_privilege('anon', 'public.fin_require_aal2()', 'execute')
    or has_function_privilege('authenticated', 'public.fin_require_aal2()', 'execute') then
    raise exception 'Хелпер fin_require_aal2 доступен клиентским ролям';
  end if;
  raise notice 'Finance aal2 verified';
end $migration$;
commit;
