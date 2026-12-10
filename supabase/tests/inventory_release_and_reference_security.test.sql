-- Transactional rollback-only verification. Requires a non-enrolled guided tour fixture entity.
begin;
set local role service_role;
do $test$
declare
  e uuid; d uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid();
  c uuid:=gen_random_uuid(); bad uuid:=gen_random_uuid(); external uuid:=gen_random_uuid();
  r public.altea_booking_components%rowtype;
begin
  select id into e from public.inventory_master_entities where entity_type='GUIDED_TOUR' and operations->>'inventorySalesControlVersion' is distinct from 'ALTEA_V1' order by id limit 1;
  if e is null then raise exception 'TEST_FIXTURE_ENTITY_MISSING'; end if;
  insert into public.altea_bookings(id) values(b),(b2);
  insert into public.inventory_dated_inventory(id,entity_id,inventory_type,service_date,start_time,variant_code,capacity_total,held,sold,public_price,currency)
    values(d,e,'GUIDED_TOUR',current_date+180,'12:00','TEST-'||d::text,10,1,2,25,'USD');
  insert into public.altea_booking_components(id,booking_id,component_type,supplier,source_entity_id,title,status,quantity,currency,unit_amount,total_amount,payload)
    values(c,b,'TOUR','SKANDI',e,'Rollback test','CONFIRMED',2,'USD',25,50,jsonb_build_object('source','INVENTORY_CONTROL_V9_12','datedInventoryId',d)),
    (bad,b2,'TOUR','SKANDI',e,'Rollback invalid capacity','CONFIRMED',3,'USD',25,75,jsonb_build_object('source','INVENTORY_CONTROL_V9_12','datedInventoryId',d)),
    (external,b,'TOUR','DUFFEL',null,'Rollback supplier','CONFIRMED',1,'USD',25,25,'{}');
  begin
    perform public.inventory_altea_release_component_v9(bad,null);
    raise exception 'TEST_EXPECTED_CAPACITY_REJECTION';
  exception when raise_exception then
    if sqlerrm<>'INVENTORY_RESERVATION_CAPACITY_MISMATCH' then raise; end if;
  end;
  begin
    perform public.inventory_altea_release_component_v9(external,null);
    raise exception 'TEST_EXPECTED_SUPPLIER_REJECTION';
  exception when raise_exception then
    if sqlerrm<>'SUPPLIER_COMPONENT_MUST_BE_SERVICED_EXTERNALLY' then raise; end if;
  end;
  if not exists(select 1 from public.inventory_dated_inventory where id=d and sold=2 and held=1 and available=7) then raise exception 'TEST_CAPACITY_BEFORE'; end if;
  r:=public.inventory_altea_release_component_v9(c,null);
  if r.status<>'REMOVED' then raise exception 'TEST_RELEASE_STATUS'; end if;
  perform public.inventory_altea_release_component_v9(c,null);
  if not exists(select 1 from public.inventory_dated_inventory where id=d and sold=0 and held=1 and available=9) then raise exception 'TEST_CAPACITY_AFTER'; end if;
  if (select count(*) from public.altea_pnr_history where booking_id=b and event_type='INVENTORY_COMPONENT_RELEASED')<>1 then raise exception 'TEST_AUDIT_IDEMPOTENCY'; end if;
  raise exception using errcode='ZX001',message='ROLLBACK_TEST_PASSED';
exception when sqlstate 'ZX001' then
  if sqlerrm<>'ROLLBACK_TEST_PASSED' then raise; end if;
end;
$test$;
rollback;
