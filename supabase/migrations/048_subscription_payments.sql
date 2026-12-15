begin;
set local lock_timeout = '5s';

create table public.pay_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  report_id uuid not null,
  account_id uuid not null,
  currency text not null default 'USD' check (currency = 'USD'),
  email text not null check (length(btrim(email)) between 3 and 254 and position('@' in email) > 1),
  service text not null check (length(btrim(service)) between 1 and 80),
  plan text not null default '' check (length(plan) <= 80),
  amount_cents bigint not null check (amount_cents between 1 and 999999999999999),
  period text not null check (period in ('monthly', 'yearly', 'once')),
  next_payment date,
  last_paid_at date,
  active boolean not null default true,
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (owner, report_id) references public.ac_reports(owner, id) on delete cascade,
  foreign key (owner, report_id, account_id, currency)
    references public.ac_accounts(owner, report_id, id, currency) on delete cascade
);

create index pay_subscriptions_report_next_idx
  on public.pay_subscriptions(owner, report_id, next_payment);
create index pay_subscriptions_email_idx
  on public.pay_subscriptions(owner, lower(email));

alter table public.pay_subscriptions enable row level security;
create policy pay_subscriptions_owner on public.pay_subscriptions
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

create table public.pay_payments (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subscription_id uuid references public.pay_subscriptions(id) on delete set null,
  report_id uuid not null,
  account_id uuid not null,
  currency text not null default 'USD' check (currency = 'USD'),
  service text not null check (length(btrim(service)) between 1 and 80),
  email text not null check (length(btrim(email)) between 3 and 254),
  plan text not null default '' check (length(plan) <= 80),
  period text not null check (period in ('monthly', 'yearly', 'once')),
  paid_at date not null,
  amount_cents bigint not null check (amount_cents between 1 and 999999999999999),
  fee_cents bigint not null default 0 check (fee_cents between 0 and 999999999999999),
  entry_id uuid unique references public.ac_entries(id) on delete cascade,
  fee_entry_id uuid references public.ac_entries(id) on delete set null,
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (owner, report_id) references public.ac_reports(owner, id) on delete cascade,
  foreign key (owner, report_id, account_id, currency)
    references public.ac_accounts(owner, report_id, id, currency) on delete cascade
);

create index pay_payments_report_paid_idx
  on public.pay_payments(owner, report_id, paid_at desc, created_at desc);

alter table public.pay_payments enable row level security;
create policy pay_payments_owner on public.pay_payments
  for select to authenticated
  using (owner = (select auth.uid()));

create function public.pay_subscription_card() returns trigger
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (
    select 1 from public.ac_accounts a
    where a.owner = new.owner
      and a.report_id = new.report_id
      and a.id = new.account_id
      and a.currency = 'USD'
      and a.kind = 'card'
  ) then
    raise exception 'Выберите карту в долларах из этого подотчёта';
  end if;
  return new;
end $$;

create trigger pay_subscriptions_card_check
  before insert or update of owner, report_id, account_id, currency
  on public.pay_subscriptions
  for each row execute function public.pay_subscription_card();

create function public.pay_make_payment(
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

revoke all on public.pay_subscriptions, public.pay_payments from public, anon, authenticated;
grant select, insert, update, delete on public.pay_subscriptions to authenticated;
grant select on public.pay_payments to authenticated;

revoke all on function public.pay_subscription_card(),
  public.pay_make_payment(uuid, uuid, uuid, date, bigint, bigint, text) from public, anon, authenticated;
do $$ begin
  if to_regrole('service_role') is not null then
    revoke all on function public.pay_subscription_card(),
      public.pay_make_payment(uuid, uuid, uuid, date, bigint, bigint, text) from service_role;
  end if;
end $$;
grant execute on function public.pay_make_payment(uuid, uuid, uuid, date, bigint, bigint, text) to authenticated;

commit;
