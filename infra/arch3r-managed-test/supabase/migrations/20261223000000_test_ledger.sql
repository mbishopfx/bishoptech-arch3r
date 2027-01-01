-- Dedicated test project only. No production/local database migration.
create schema if not exists managed_test_private;
revoke all on schema managed_test_private from public, anon, authenticated;

create table managed_test_private.grant_account (
  singleton boolean primary key default true check (singleton),
  subject uuid not null unique,
  started_at timestamptz not null default now(),
  spent_micros bigint not null default 0 check (spent_micros >= 0),
  blocked boolean not null default false
);
create table managed_test_private.runs (
  id uuid primary key default gen_random_uuid(),
  subject uuid not null references managed_test_private.grant_account(subject),
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  state text not null default 'reserved' check (state in ('reserved', 'settled', 'void')),
  generation_id text unique,
  cost_micros bigint check (cost_micros >= 0)
);
create unique index managed_test_one_active on managed_test_private.runs(subject) where state = 'reserved';
revoke all on all tables in schema managed_test_private from public, anon, authenticated;

create function public.managed_test_admit(p_subject uuid, p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a managed_test_private.grant_account%rowtype; r uuid;
begin
  if p_subject is null or p_request_id is null then raise exception 'denied'; end if;
  -- Serialize first grant creation and all admissions, even across processes.
  perform pg_catalog.pg_advisory_xact_lock(391473328001);
  insert into managed_test_private.grant_account(subject) values (p_subject) on conflict (singleton) do nothing;
  select * into a from managed_test_private.grant_account where singleton for update;
  if a.subject <> p_subject or a.blocked or now() >= a.started_at + interval '14 days' or a.spent_micros >= 25000000 then raise exception 'denied'; end if;
  if exists (select 1 from managed_test_private.runs where subject = p_subject and state = 'reserved') then raise exception 'denied'; end if;
  if (select count(*) from managed_test_private.runs where subject = p_subject and created_at > now() - interval '1 minute') >= 10 then raise exception 'denied'; end if;
  insert into managed_test_private.runs(subject, request_id) values (p_subject, p_request_id) returning id into r;
  return r;
end $$;

create function public.managed_test_settle(p_run uuid, p_generation text, p_micros bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare r managed_test_private.runs%rowtype;
begin
  if p_run is null or p_generation is null or length(p_generation) = 0 or p_micros is null or p_micros < 0 or p_micros > 1000000000 then raise exception 'invalid settlement'; end if;
  select * into r from managed_test_private.runs where id = p_run for update;
  if not found then raise exception 'unknown reservation'; end if;
  if r.state = 'void' then raise exception 'void reservation'; end if;
  if r.state = 'settled' then
    if r.generation_id = p_generation and r.cost_micros = p_micros then return; end if;
    raise exception 'settlement mismatch';
  end if;
  update managed_test_private.grant_account set spent_micros = spent_micros + p_micros, blocked = blocked or spent_micros + p_micros > 25000000 where subject = r.subject;
  update managed_test_private.runs set state = 'settled', generation_id = p_generation, cost_micros = p_micros where id = p_run;
end $$;
revoke all on function public.managed_test_admit(uuid, uuid) from public, anon, authenticated;
revoke all on function public.managed_test_settle(uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.managed_test_admit(uuid, uuid) to service_role;
grant execute on function public.managed_test_settle(uuid, text, bigint) to service_role;
