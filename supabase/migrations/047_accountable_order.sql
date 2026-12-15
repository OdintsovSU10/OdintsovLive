begin;
set local lock_timeout = '5s';
alter table public.ac_entries add column created_at timestamptz not null default now();
create index if not exists ac_entries_report_created_idx
  on public.ac_entries(report_id, created_at desc, id);
commit;
