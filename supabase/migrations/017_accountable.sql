begin;

create table public.ac_reports (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) between 1 and 150),
  purpose text not null default '', starts date not null, ends date check (ends >= starts),
  unique(owner,id)
);

create table public.ac_accounts (
  id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid(), report_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 100 and regexp_replace(title,'[^0-9]','','g') !~ '[0-9]{5}'),
  kind text not null check (kind in ('cash','card')), country text check (length(country)<=80 and country !~ '[0-9]'),
  last4 text, currency text not null check (currency in ('RUB','USD','EUR','GBP','CHF','CNY','JPY','KRW','KZT','KGS','UZS','AMD','AZN','GEL','BYN','TRY','AED','THB','VND','INR','CAD','AUD','HKD','SGD','PLN','CZK','SEK','NOK','DKK','IDR','BHD','KWD','OMR')),
  check ((kind='cash' and last4 is null) or (kind='card' and last4 is not null and last4 ~ '^[0-9]{4}$')),
  foreign key(owner,report_id) references public.ac_reports(owner,id) on delete cascade,
  unique(owner,report_id,id,currency)
);

-- Store integer minor units, not floating point or converted amounts.
create table public.ac_entries (
  id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid(), report_id uuid not null,
  dated date not null, kind text not null check (kind in ('issue','move','payment','external','fee','refund','return')),
  account_id uuid not null, currency text not null, amount bigint not null check (amount between 1 and 999999999999999),
  other_id uuid, other_currency text, received bigint check (received between 1 and 999999999999999),
  note text not null default '' check (kind <> 'external' or length(trim(note))>0),
  foreign key(owner,report_id,account_id,currency) references public.ac_accounts(owner,report_id,id,currency) on delete cascade,
  foreign key(owner,report_id,other_id,other_currency) references public.ac_accounts(owner,report_id,id,currency),
  check ((kind='move' and other_id is not null and other_currency is not null and received is not null
          and other_id <> account_id and (currency <> other_currency or received=amount)) or
         (kind<>'move' and other_id is null and other_currency is null and received is null))
);
create index ac_entries_report_date on public.ac_entries(report_id,dated,id);

do $$
declare t text;
begin
  foreach t in array array['ac_reports','ac_accounts','ac_entries'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy ac_owner on public.%I for all to authenticated using (owner=(select auth.uid())) with check (owner=(select auth.uid()))',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select,insert on public.%I to authenticated',t);
  end loop;
end $$;
grant update (dated,kind,account_id,currency,amount,other_id,other_currency,received,note),delete on public.ac_entries to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('ac-receipts','ac-receipts',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);

-- Isolate this bucket even when unrelated permissive policies exist.
create policy ac_storage_guard on storage.objects as restrictive for all to public
  using (bucket_id <> 'ac-receipts' or (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id <> 'ac-receipts' or (storage.foldername(name))[1]=auth.uid()::text);
create policy ac_storage_entry on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'ac-receipts' or (name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$' and exists (
    select 1 from public.ac_entries e where e.owner=auth.uid() and e.id::text=(storage.foldername(name))[2]
  )));
create policy ac_storage_no_update on storage.objects as restrictive for update to public
  using (bucket_id <> 'ac-receipts') with check (bucket_id <> 'ac-receipts');
create policy ac_storage_read on storage.objects for select to authenticated using (bucket_id='ac-receipts' and (storage.foldername(name))[1]=auth.uid()::text);
create policy ac_storage_add on storage.objects for insert to authenticated with check (bucket_id='ac-receipts' and (storage.foldername(name))[1]=auth.uid()::text);
create policy ac_storage_remove on storage.objects for delete to authenticated using (bucket_id='ac-receipts' and (storage.foldername(name))[1]=auth.uid()::text);

commit;
