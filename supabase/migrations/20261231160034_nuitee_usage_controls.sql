-- Website and staff Nuitée traffic share one UTC calendar-month budget.
-- Only published, indicative homepage prices can be cached. No credentials,
-- guest data, sessions, offer IDs or prebooking tokens belong here.
begin;
create schema if not exists skandi_nuitee;
revoke all on schema skandi_nuitee from public, anon, authenticated;
grant usage on schema skandi_nuitee to service_role;

create table skandi_nuitee.limits (
  mode text primary key check (mode in ('live','sandbox')),
  search_limit integer not null default 1000 check (search_limit between 0 and 1000000),
  unit_micros integer check (unit_micros between 1 and 100000000),
  budget_cents integer check (budget_cents between 0 and 100000000),
  revision integer not null default 1,
  check ((unit_micros is null) = (budget_cents is null))
);
insert into skandi_nuitee.limits (mode) values ('live'), ('sandbox');
create table skandi_nuitee.changes (
  mode text not null, revision integer not null, changed_at timestamptz not null default now(),
  actor uuid not null, settings jsonb not null, primary key(mode,revision)
);
create table skandi_nuitee.usage (
  mode text not null references skandi_nuitee.limits(mode), period date not null,
  calls jsonb not null default '{}', searches int not null default 0,
  reserved_micros bigint not null default 0, confirmed int not null default 0,
  hits int not null default 0, blocked int not null default 0, failures int not null default 0,
  primary key(mode,period)
);
create table skandi_nuitee.requests (
  mode text not null, fingerprint text not null, operation text not null, ticket uuid not null,
  period date not null, state text not null, expires_at timestamptz not null,
  prices jsonb, checked_at timestamptz, primary key(mode,fingerprint)
);
create index nuitee_expired_requests on skandi_nuitee.requests(mode,expires_at);

alter table skandi_nuitee.limits enable row level security;
alter table skandi_nuitee.changes enable row level security;
alter table skandi_nuitee.usage enable row level security;
alter table skandi_nuitee.requests enable row level security;
revoke all on all tables in schema skandi_nuitee from public, anon, authenticated;
grant select, update on skandi_nuitee.limits to service_role;
grant insert on skandi_nuitee.changes to service_role;
grant select, insert, update on skandi_nuitee.usage to service_role;
grant select, insert, update, delete on skandi_nuitee.requests to service_role;

create or replace function public.nuitee_request_v1(p_mode text, p_action text, p_args jsonb default '{}')
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  cfg skandi_nuitee.limits%rowtype;
  totals skandi_nuitee.usage%rowtype;
  req skandi_nuitee.requests%rowtype;
  stamp timestamptz;
  bucket date;
  op text := p_args->>'operation';
  k text := p_args->>'key';
  ticket_id uuid;
  price_data jsonb;
  is_search boolean;
  effective_limit integer;
  unit_price integer;
  budget integer;
  projected bigint;
begin
  -- Serialize the short reservation transactions, never the supplier network call.
  select * into strict cfg from skandi_nuitee.limits where mode=p_mode for update;
  stamp := clock_timestamp();
  bucket := date_trunc('month',stamp at time zone 'UTC')::date;

  if p_action='finish' then
    select * into req from skandi_nuitee.requests where mode=p_mode and fingerprint=k
      and ticket=(p_args->>'ticket')::uuid and state='pending';
    if not found then return '{"state":"stale"}'::jsonb; end if;
    op := req.operation;
    update skandi_nuitee.usage set
      confirmed=confirmed+case when op='book' and p_args->>'result'='confirmed' then 1 else 0 end,
      failures=failures+case when p_args->>'result' in ('failed','unknown') then 1 else 0 end
      where mode=p_mode and period=req.period;
    if op='home' and p_args->>'result'='ok' then
      price_data:=p_args->'prices';
      if jsonb_typeof(price_data) is distinct from 'array' or jsonb_array_length(price_data)>100 or
        exists(select 1 from jsonb_array_elements(price_data) el where
          jsonb_typeof(el) is distinct from 'object' or el - array['id','amount','currency'] <> '{}'::jsonb or
          coalesce(el->>'id','') !~ '^lp[a-z0-9]{1,64}$' or coalesce(el->>'currency','') !~ '^(SEK|USD|DKK|NOK|EUR)$' or
          coalesce(el->>'amount','') !~ '^[0-9]{1,12}[.][0-9]{2}$') then
        raise exception 'INVALID_NUITEE_PRICE_CACHE';
      end if;
      update skandi_nuitee.requests set state='cached',prices=price_data,checked_at=stamp,
        expires_at=stamp+case when jsonb_array_length(price_data)>0 then interval '10 minutes' else interval '1 minute' end
        where mode=p_mode and fingerprint=k returning * into req;
      return jsonb_build_object('state','cached','prices',req.prices,'checkedAt',req.checked_at,'expiresAt',req.expires_at);
    elsif op='home' or (op in ('book','cancel') and p_args->>'result' <> 'failed') then
      update skandi_nuitee.requests set state='held',expires_at=stamp+
        case when op='home' then interval '20 seconds' else interval '24 hours' end
        where mode=p_mode and fingerprint=k;
    else
      delete from skandi_nuitee.requests where mode=p_mode and fingerprint=k;
    end if;
    return '{"state":"finished"}'::jsonb;
  end if;

  insert into skandi_nuitee.usage(mode,period) values(p_mode,bucket) on conflict do nothing;
  select * into strict totals from skandi_nuitee.usage where mode=p_mode and period=bucket;

  if p_action='configure' then
    if cfg.revision is distinct from (p_args->>'revision')::integer then raise exception 'NUITEE_LIMIT_CHANGED'; end if;
    unit_price := (p_args->>'unitMicros')::integer;
    budget := (p_args->>'budgetCents')::integer;
    update skandi_nuitee.limits set search_limit=(p_args->>'limit')::integer,revision=revision+1,
      unit_micros=unit_price,budget_cents=budget where mode=p_mode returning * into cfg;
    insert into skandi_nuitee.changes(mode,revision,actor,settings)
      values(p_mode,cfg.revision,(p_args->>'actor')::uuid,to_jsonb(cfg));
  end if;

  -- Apply the whole month's usage if a contract price is entered mid-month.
  -- Lowering a price must never erase the amount previously reserved.
  projected := greatest(totals.reserved_micros,totals.searches::bigint*coalesce(cfg.unit_micros,0));
  effective_limit := cfg.search_limit;
  if cfg.unit_micros is not null then
    effective_limit := least(effective_limit,totals.searches+greatest(0::bigint,
      (cfg.budget_cents::bigint*10000-projected)/cfg.unit_micros));
  end if;
  if p_action in ('status','configure') then
    return jsonb_build_object('mode',p_mode,'month',bucket,'revision',cfg.revision,'limit',cfg.search_limit,
      'unitMicros',cfg.unit_micros,'budgetCents',cfg.budget_cents,
      'estimatedMicros',case when cfg.unit_micros is not null then projected end,
      'effectiveLimit',effective_limit,'searches',totals.searches,'remaining',greatest(0,effective_limit-totals.searches),
      'calls',totals.calls,'cacheHits',totals.hits,'blocked',totals.blocked,'failures',totals.failures,'confirmed',totals.confirmed);
  end if;
  if p_action is distinct from 'begin' or coalesce(k,'') !~ '^[a-f0-9]{64}$' or
      coalesce(op,'') not in ('home','search','rooms','prebook','verify','book','retrieve','cancel') then
    raise exception 'NUITEE_REQUEST_INVALID';
  end if;
  delete from skandi_nuitee.requests where mode=p_mode and fingerprint in
    (select fingerprint from skandi_nuitee.requests where mode=p_mode and expires_at<=stamp order by expires_at limit 20);
  select * into req from skandi_nuitee.requests where mode=p_mode and fingerprint=k and expires_at>stamp;
  if found then
    if req.operation<>op then raise exception 'NUITEE_REQUEST_CONFLICT'; end if;
    if req.state='cached' then
      update skandi_nuitee.usage set hits=hits+1 where mode=p_mode and period=bucket;
      return jsonb_build_object('state','cached','prices',req.prices,'checkedAt',req.checked_at,'expiresAt',req.expires_at);
    end if;
    return jsonb_build_object('state',req.state);
  end if;
  is_search := op in ('home','search','rooms');
  if is_search and totals.searches>=effective_limit then
    update skandi_nuitee.usage set blocked=blocked+1 where mode=p_mode and period=bucket;
    return '{"state":"limit"}'::jsonb;
  end if;
  ticket_id := gen_random_uuid();
  insert into skandi_nuitee.requests(mode,fingerprint,operation,ticket,period,state,expires_at)
    values(p_mode,k,op,ticket_id,bucket,'pending',stamp+
      case when op in ('book','cancel') then interval '24 hours' else interval '60 seconds' end)
    on conflict (mode,fingerprint) do update set operation=excluded.operation,ticket=excluded.ticket,
      period=excluded.period,state='pending',expires_at=excluded.expires_at,prices=null,checked_at=null;
  update skandi_nuitee.usage set
    calls=jsonb_set(calls,array[op],to_jsonb(coalesce((calls->>op)::int,0)+1)),
    searches=searches+is_search::integer,
    reserved_micros=projected+case when is_search then coalesce(cfg.unit_micros,0) else 0 end
    where mode=p_mode and period=bucket;
  return jsonb_build_object('state','allowed','ticket',ticket_id);
end $$;
revoke all on function public.nuitee_request_v1(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.nuitee_request_v1(text,text,jsonb) to service_role;
commit;
