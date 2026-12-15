-- Adopt the December installation or install the same contract atomically.
begin;
set local search_path = pg_catalog, public, extensions, pg_temp;
set local lock_timeout = '5s';

do $migration$
declare
  tables constant text[] := array['ac_reports','ac_accounts','ac_entries'];
  policies constant text[] := array['ac_storage_guard','ac_storage_entry','ac_storage_no_update','ac_storage_read','ac_storage_add','ac_storage_remove'];
  storage_table constant regclass := 'storage.objects'::regclass;
  object_count integer;
  adopting boolean;
  ns text; obj text; persistence text; t text; perm text; col record; expected boolean;
  target oid; model oid; r record; p record;
  cols jsonb[]; cons jsonb[]; pols jsonb[];
begin
  perform pg_advisory_xact_lock(451703,45);
  if not (select relrowsecurity from pg_class where oid=storage_table) then
    raise exception 'RLS on storage.objects is required';
  end if;
  select (select count(*) from unnest(tables || array['ac_entries_report_date']) n where to_regclass('public.'||n) is not null)
       + (select count(*) from storage.buckets where id='ac-receipts' or name='ac-receipts')
       + (select count(*) from pg_policy where polrelid=storage_table and polname=any(policies)) into object_count;
  adopting := object_count <> 0;
  -- Optional production interlock: a wrong/empty database must not be initialized.
  if current_setting('accountable.require_existing',true)='on' and not adopting then
    raise exception 'Expected an existing accountable installation, found none';
  end if;
  if adopting and object_count <> 11 then
    raise exception 'Partial accountable installation (% of 11 objects); inspect without replaying legacy 017',object_count;
  end if;

  -- On adoption all model DDL targets temporary relations, never live tables.
  ns := case when adopting then 'pg_temp' else 'public' end;
  persistence := case when adopting then 'temporary' else '' end;
  obj := case when adopting then 'pg_temp.objects' else 'storage.objects' end;
  if adopting then
    create temporary table ac_model_users(id uuid primary key) on commit drop;
    create temporary table objects (like storage.objects) on commit drop;
  end if;
  execute format($ddl$create %s table %I.ac_reports (
    id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references %s on delete cascade,
    title text not null check (length(trim(title)) between 1 and 150), purpose text not null default '',
    starts date not null, ends date check (ends >= starts), unique(owner,id)) %s$ddl$,
    persistence,ns,case when adopting then 'pg_temp.ac_model_users' else 'auth.users' end,case when adopting then 'on commit drop' else '' end);
  execute format($ddl$create %3$s table %1$I.ac_accounts (
    id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid(), report_id uuid not null,
    title text not null check (length(trim(title)) between 1 and 100 and regexp_replace(title,'[^0-9]','','g') !~ '[0-9]{5}'),
    kind text not null check (kind in ('cash','card')), country text check (length(country)<=80 and country !~ '[0-9]'),
    last4 text, currency text not null check (currency in ('RUB','USD','EUR','GBP','CHF','CNY','JPY','KRW','KZT','KGS','UZS','AMD','AZN','GEL','BYN','TRY','AED','THB','VND','INR','CAD','AUD','HKD','SGD','PLN','CZK','SEK','NOK','DKK','IDR','BHD','KWD','OMR')),
    check ((kind='cash' and last4 is null) or (kind='card' and last4 is not null and last4 ~ '^[0-9]{4}$')),
    foreign key(owner,report_id) references %1$I.ac_reports(owner,id) on delete cascade, unique(owner,report_id,id,currency)) %2$s$ddl$,
    ns,case when adopting then 'on commit drop' else '' end,persistence);
  execute format($ddl$create %3$s table %1$I.ac_entries (
    id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid(), report_id uuid not null,
    dated date not null, kind text not null check (kind in ('issue','move','payment','external','fee','refund','return')),
    account_id uuid not null, currency text not null, amount bigint not null check (amount between 1 and 999999999999999),
    other_id uuid, other_currency text, received bigint check (received between 1 and 999999999999999),
    note text not null default '' check (kind <> 'external' or length(trim(note))>0),
    foreign key(owner,report_id,account_id,currency) references %1$I.ac_accounts(owner,report_id,id,currency) on delete cascade,
    foreign key(owner,report_id,other_id,other_currency) references %1$I.ac_accounts(owner,report_id,id,currency),
    check ((kind='move' and other_id is not null and other_currency is not null and received is not null
           and other_id <> account_id and (currency <> other_currency or received=amount)) or
           (kind<>'move' and other_id is null and other_currency is null and received is null))) %2$s$ddl$,
    ns,case when adopting then 'on commit drop' else '' end,persistence);

  foreach t in array tables loop
    execute format('alter table %I.%I enable row level security',ns,t);
    execute format('create policy ac_owner on %I.%I for all to authenticated using (owner=(select auth.uid())) with check (owner=(select auth.uid()))',ns,t);
    if not adopting then
      execute format('revoke all on public.%I from public, anon, authenticated',t);
      execute format('grant select,insert on public.%I to authenticated',t);
    end if;
  end loop;
  if not adopting then
    create index ac_entries_report_date on public.ac_entries(report_id,dated,id);
    grant update (dated,kind,account_id,currency,amount,other_id,other_currency,received,note),delete on public.ac_entries to authenticated;
    insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
      values ('ac-receipts','ac-receipts',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);
  end if;
  execute format($ddl$create policy ac_storage_guard on %s as restrictive for all to public
    using (bucket_id <> 'ac-receipts' or (storage.foldername(name))[1]=auth.uid()::text)
    with check (bucket_id <> 'ac-receipts' or (storage.foldername(name))[1]=auth.uid()::text)$ddl$,obj);
  execute format($ddl$create policy ac_storage_entry on %s as restrictive for insert to authenticated
    with check (bucket_id <> 'ac-receipts' or (name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$' and exists (
      select 1 from public.ac_entries e where e.owner=auth.uid() and e.id::text=(storage.foldername(name))[2])))$ddl$,obj);
  execute format($ddl$create policy ac_storage_no_update on %s as restrictive for update to public
    using (bucket_id <> 'ac-receipts') with check (bucket_id <> 'ac-receipts')$ddl$,obj);
  execute format($ddl$create policy ac_storage_read on %s for select to authenticated using (bucket_id='ac-receipts' and (storage.foldername(name))[1]=auth.uid()::text)$ddl$,obj);
  execute format($ddl$create policy ac_storage_add on %s for insert to authenticated with check (bucket_id='ac-receipts' and (storage.foldername(name))[1]=auth.uid()::text)$ddl$,obj);
  execute format($ddl$create policy ac_storage_remove on %s for delete to authenticated using (bucket_id='ac-receipts' and (storage.foldername(name))[1]=auth.uid()::text)$ddl$,obj);

  if not exists (select from storage.buckets where id='ac-receipts' and name=id and public is false and file_size_limit=10485760
    and allowed_mime_types @> array['image/jpeg','image/png','image/webp','application/pdf'] and cardinality(allowed_mime_types)=4) then
    raise exception 'Incompatible ac-receipts bucket';
  end if;
  if not exists (select from pg_index i join pg_class c on c.oid=i.indexrelid join pg_am am on am.oid=c.relam
    where i.indrelid='public.ac_entries'::regclass and i.indexrelid='public.ac_entries_report_date'::regclass and am.amname='btree'
    and i.indisvalid and i.indisready and not i.indisunique and i.indpred is null and i.indnatts=3 and i.indnkeyatts=3
    and array(select pg_get_indexdef(i.indexrelid,k,false) from generate_series(1,3) k)=array['report_id','dated','id']) then
    raise exception 'Incompatible ac_entries_report_date index';
  end if;

  foreach t in array tables loop
    target := ('public.'||t)::regclass;
    if not exists (select from pg_class where oid=target and relkind='r' and relpersistence='p' and relrowsecurity)
       or exists (select from pg_roles where rolname in ('authenticated','anon') and (rolsuper or rolbypassrls)) then
      raise exception 'Unprotected or incompatible table public.%',t;
    end if;
    foreach perm in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      expected := perm in ('SELECT','INSERT') or (perm='DELETE' and t='ac_entries');
      if has_table_privilege('anon',target,perm) or has_table_privilege('authenticated',target,perm)<>expected then
        raise exception 'Unexpected effective % privilege on %',perm,t;
      end if;
      if perm in ('SELECT','INSERT','UPDATE','REFERENCES') then
        for col in select attnum,attname from pg_attribute where attrelid=target and attnum>0 and not attisdropped loop
          expected := perm in ('SELECT','INSERT') or (t='ac_entries' and perm='UPDATE'
            and col.attname in ('dated','kind','account_id','currency','amount','other_id','other_currency','received','note'));
          if has_column_privilege('anon',target,col.attnum,perm) or has_column_privilege('authenticated',target,col.attnum,perm)<>expected then
            raise exception 'Unexpected effective % privilege on %.%',perm,t,col.attname;
          end if;
        end loop;
      end if;
    end loop;
    if not adopting then continue; end if;
    model := ('pg_temp.'||t)::regclass;
    cols := '{}'; cons := '{}';
    for r in select unnest(array[target,model]) as rel loop
      cols := array_append(cols,(select jsonb_agg(jsonb_build_array(a.attname,a.atttypid,a.atttypmod,a.attnotnull,a.attcollation,
        a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid)) order by a.attname)
        from pg_attribute a left join pg_attrdef d on (d.adrelid,d.adnum)=(a.attrelid,a.attnum)
        where a.attrelid=r.rel and a.attnum>0 and not a.attisdropped
          and (r.rel <> 'public.ac_entries'::regclass or a.attname <> 'created_at')));
      -- Compare FK catalog fields directly, mapping only the three model targets.
      cons := array_append(cons,(select jsonb_agg(def order by def) from (
        select case when c.contype='f' then jsonb_build_array('fk', c.conkey,
          case c.confrelid when 'pg_temp.ac_model_users'::regclass then 'auth.users'::regclass::oid
            when 'pg_temp.ac_accounts'::regclass then 'public.ac_accounts'::regclass::oid
            when 'pg_temp.ac_reports'::regclass then 'public.ac_reports'::regclass::oid else c.confrelid end,
          array(select attname from unnest(c.confkey) with ordinality k(num,pos) join pg_attribute a
            on a.attrelid=c.confrelid and a.attnum=k.num order by k.pos),
          c.confupdtype,c.confdeltype,c.confmatchtype,c.condeferrable,c.condeferred,c.convalidated)
          else to_jsonb(pg_get_constraintdef(c.oid)) end as def from pg_constraint c where c.conrelid=r.rel) defs));
    end loop;
    if cols[1] is distinct from cols[2] or cons[1] is distinct from cons[2] or exists
      (select from pg_trigger where tgrelid=target and (not tgisinternal or tgenabled not in ('O','A'))) then
      raise exception 'Column/default/constraint/trigger mismatch on public.%',t;
    end if;
  end loop;
  if adopting then
    foreach t in array tables || array['objects'] loop
      target := case when t='objects' then storage_table else ('public.'||t)::regclass end;
      model := ('pg_temp.'||t)::regclass;
      pols := '{}';
      for p in select unnest(array[target,model]) as rel loop
        pols := array_append(pols,(select jsonb_agg(jsonb_build_array(polname,polcmd,polpermissive,polroles,
          pg_get_expr(polqual,polrelid),pg_get_expr(polwithcheck,polrelid)) order by polname)
          from pg_policy where polrelid=p.rel and (t<>'objects' or polname=any(policies))));
      end loop;
      if pols[1] is distinct from pols[2] then raise exception 'Policy mismatch on %',t; end if;
    end loop;
  end if;
  raise notice 'Accountable schema verified (adopt existing: %)',adopting;
end $migration$;
commit;
