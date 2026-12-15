begin;
set local lock_timeout = '5s';
alter table public.ac_entries
  alter column created_at set default clock_timestamp();
commit;
