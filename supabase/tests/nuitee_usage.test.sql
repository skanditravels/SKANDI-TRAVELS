-- Run with psql -v ON_ERROR_STOP=1 in an EMPTY disposable database only.
create role anon;
create role authenticated;
create role service_role bypassrls;
\ir ../migrations/20261231160034_nuitee_usage_controls.sql
do $$
begin
  assert not has_function_privilege('anon','public.nuitee_request_v1(text,text,jsonb)','EXECUTE');
  assert not has_function_privilege('authenticated','public.nuitee_request_v1(text,text,jsonb)','EXECUTE');
  assert not has_schema_privilege('authenticated','skandi_nuitee','USAGE');
  assert not has_table_privilege('anon','skandi_nuitee.requests','SELECT');
  assert (select count(*)=4 from pg_class where relnamespace='skandi_nuitee'::regnamespace and relrowsecurity);
end $$;
set role service_role;
do $$
declare
  s jsonb;
  req jsonb;
  home jsonb := jsonb_build_object('operation','home','key',repeat('a',64));
  room jsonb := jsonb_build_object('operation','rooms','key',repeat('b',64));
  find jsonb := jsonb_build_object('operation','search','key',repeat('c',64));
  settings jsonb := '{"revision":1,"limit":2,"actor":"b9792402-8d2e-4b04-accb-568c22b2fd62"}';
  args jsonb;
  op text;
  i int := 0;
begin
  s:=public.nuitee_request_v1('live','status');
  assert s->>'limit'='1000' and s->>'remaining'='1000' and (s->>'estimatedMicros') is null;
  assert (s->>'month')::date=date_trunc('month',current_timestamp at time zone 'UTC')::date;
  s:=public.nuitee_request_v1('live','configure',settings);
  assert s->>'revision'='2' and s->>'remaining'='2';
  begin
    perform public.nuitee_request_v1('live','configure',settings);
    raise exception 'Stale revision accepted';
  exception when others then if SQLERRM<>'NUITEE_LIMIT_CHANGED' then raise; end if; end;
  req:=public.nuitee_request_v1('live','begin',home);
  assert req->>'state'='allowed';
  assert public.nuitee_request_v1('live','begin',home)->>'state'='pending';
  args:=home||jsonb_build_object('ticket',req->>'ticket','result','ok');
  assert public.nuitee_request_v1('live','finish',args||jsonb_build_object('ticket',gen_random_uuid()))->>'state'='stale';
  begin
    perform public.nuitee_request_v1('live','finish',args||'{"prices":[{"id":"lp1","currency":"USD","amount":"90.50","offerId":"disallowed"}]}'::jsonb);
    raise exception 'Unexpected cache fields accepted';
  exception when others then if SQLERRM<>'INVALID_NUITEE_PRICE_CACHE' then raise; end if; end;
  s:=public.nuitee_request_v1('live','finish',args||'{"prices":[{"id":"lp1","currency":"USD","amount":"90.50"}]}'::jsonb);
  assert s->>'state'='cached' and (s->>'expiresAt')::timestamptz-(s->>'checkedAt')::timestamptz=interval '10 minutes';
  assert public.nuitee_request_v1('live','finish',args)->>'state'='stale';
  req:=public.nuitee_request_v1('live','begin',room);
  assert req->>'state'='allowed';
  perform public.nuitee_request_v1('live','finish',room||jsonb_build_object('ticket',req->>'ticket','result','failed'));
  assert public.nuitee_request_v1('live','begin',find)->>'state'='limit';
  assert public.nuitee_request_v1('live','begin',home)#>>'{prices,0,amount}'='90.50';
  update skandi_nuitee.requests set expires_at=clock_timestamp()-interval '1 second' where mode='live' and operation='home';
  assert public.nuitee_request_v1('live','begin',home)->>'state'='limit';
  foreach op in array array['prebook','verify','book','retrieve','cancel'] loop
    i:=i+1;
    args:=jsonb_build_object('key',repeat(i::text,64),'operation',op);
    req:=public.nuitee_request_v1('live','begin',args);
    assert req->>'state'='allowed';
    perform public.nuitee_request_v1('live','finish',args||jsonb_build_object('ticket',req->>'ticket',
      'result',case op when 'book' then 'confirmed' when 'cancel' then 'unknown' else 'ok' end));
    if op in ('book','cancel') then
      assert public.nuitee_request_v1('live','begin',args)->>'state'='held';
    end if;
  end loop;
  s:=public.nuitee_request_v1('live','status');
  assert s->>'searches'='2' and s#>>'{calls,home}'='1' and s#>>'{calls,rooms}'='1' and s#>>'{calls,verify}'='1';
  assert s->>'blocked'='2' and s->>'failures'='2' and s->>'cacheHits'='1' and s->>'confirmed'='1';
  s:=public.nuitee_request_v1('live','configure',settings||'{"revision":2,"limit":1000,"unitMicros":12000,"budgetCents":4}'::jsonb);
  assert s->>'estimatedMicros'='24000' and s->>'remaining'='1';
  assert public.nuitee_request_v1('live','begin',find)->>'state'='allowed';
  assert public.nuitee_request_v1('live','begin',room)->>'state'='limit';
  s:=public.nuitee_request_v1('live','configure',settings||'{"revision":3,"limit":1000,"unitMicros":5000,"budgetCents":4}'::jsonb);
  assert s->>'estimatedMicros'='36000' and s->>'remaining'='0';
  s:=public.nuitee_request_v1('live','configure',settings||'{"revision":4,"limit":0}'::jsonb);
  assert s->>'searches'='3' and s->>'remaining'='0' and s->>'limit'='0';
  assert public.nuitee_request_v1('sandbox','status')->>'remaining'='1000';
  assert public.nuitee_request_v1('sandbox','begin',find)->>'state'='allowed';
  -- Simulate an earlier month, retaining the previous bucket.
  update skandi_nuitee.usage set period=(period-interval '1 month')::date where mode='sandbox';
  assert public.nuitee_request_v1('sandbox','status')->>'remaining'='1000';
end $$;
reset role;
do $$ begin
  assert (select count(*)=4 from skandi_nuitee.changes where mode='live');
end $$;
