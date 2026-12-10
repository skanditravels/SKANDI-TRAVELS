-- Run ONLY on an isolated staging database after installing
-- supabase/staging/customer_inventory_holds.sql. Rolls back all fixtures.
begin;
do $test$
declare
  entity uuid:=gen_random_uuid();
  departure uuid:=gen_random_uuid();
  cart uuid:=gen_random_uuid();
  other_cart uuid:=gen_random_uuid();
  hold_id uuid:=gen_random_uuid();
  hold2 uuid:=gen_random_uuid();
  rev_cart timestamptz;
  rev_other timestamptz;
  rev_entity timestamptz;
  rev_departure timestamptz;
  h public.inventory_customer_holds%rowtype;
  n integer;
begin
  insert into public.inventory_master_entities(id,public_id,entity_type,code,name,status,active,customer_visible,altea_visible,source,details,commercial,operations)
  values(entity,'IC07-'||entity,'GUIDED_TOUR','IC07-'||entity,'Isolated hold fixture','PUBLISHED',true,true,true,'SKANDI',
    '{"tourType":"SKANDI_GUIDED","timezone":"UTC"}','{"currency":"USD"}','{"inventorySalesControlVersion":"ALTEA_V1","bookingAvailable":true}')
  returning updated_at into rev_entity;
  insert into public.inventory_dated_inventory(id,entity_id,inventory_type,service_date,start_time,capacity_total,public_price,currency,price_basis,booking_cutoff_hours)
  values(departure,entity,'GUIDED_TOUR',current_date+5,'12:00',2,25,'USD','PER_PERSON',1) returning updated_at into rev_departure;
  insert into public.booking_carts(id,cart_id,member_id,status,currency,selected_offer_id,expires_at,payload)
  values(cart,cart::text,'IC07-OWNER','OfferAccepted','USD','IC07-OFFER',clock_timestamp()+interval '1 hour','{"productType":"FLIGHT_ONLY"}')
  returning updated_at into rev_cart;
  insert into public.booking_carts(id,cart_id,member_id,status,currency,selected_offer_id,expires_at,payload)
  values(other_cart,other_cart::text,'IC07-OTHER','OfferAccepted','USD','IC07-OFFER',clock_timestamp()+interval '1 hour','{"productType":"FLIGHT_ONLY"}') returning updated_at into rev_other;
  begin
    perform public.inventory_customer_create_hold_v1(hold_id,cart,entity,departure,'IC07-OWNER',null,2,25,'USD',rev_cart,rev_entity,rev_departure,'IC07-OFFER',null);
    raise exception 'TEST_EXPECTED_NOT_ENROLLED';
  exception when raise_exception then
    if sqlerrm<>'CUSTOMER_HOLD_NOT_ENROLLED' then raise; end if;
  end;
  insert into public.inventory_customer_hold_enrollment(entity_id,enabled) values(entity,true);
  begin
    perform public.inventory_customer_create_hold_v1(hold_id,cart,entity,departure,'IC07-OTHER',null,2,25,'USD',rev_cart,rev_entity,rev_departure,'IC07-OFFER',null);
    raise exception 'TEST_EXPECTED_ACCESS_DENIED';
  exception when raise_exception then
    if sqlerrm<>'CUSTOMER_HOLD_ACCESS_DENIED' then raise; end if;
  end;
  h:=public.inventory_customer_create_hold_v1(hold_id,cart,entity,departure,'IC07-OWNER',null,2,25,'USD',rev_cart,rev_entity,rev_departure,'IC07-OFFER',null);
  if h.state<>'HELD' or h.expires_at>clock_timestamp()+interval '15 minutes' then raise exception 'TEST_HOLD_STATE'; end if;
  perform public.inventory_customer_create_hold_v1(hold_id,cart,entity,departure,'IC07-OWNER',null,2,25,'USD',rev_cart,rev_entity,rev_departure,'IC07-OFFER',null);
  select count(*) into n from public.inventory_dated_inventory where id=departure and held=2 and sold=0 and available=0;
  if n<>1 then raise exception 'TEST_CAPACITY'; end if;
  begin
    perform public.inventory_customer_create_hold_v1(hold_id,cart,entity,departure,'IC07-OWNER',null,1,25,'USD',rev_cart,rev_entity,rev_departure,'IC07-OFFER',null);
    raise exception 'TEST_EXPECTED_IDEMPOTENCY_MISMATCH';
  exception when raise_exception then
    if sqlerrm<>'CUSTOMER_HOLD_IDEMPOTENCY_MISMATCH' then raise; end if;
  end;
  begin
    perform public.inventory_customer_create_hold_v1(hold2,other_cart,entity,departure,'IC07-OTHER',null,1,25,'USD',rev_other,rev_entity,rev_departure,'IC07-OFFER',null);
    raise exception 'TEST_EXPECTED_CAPACITY_BLOCK';
  exception when raise_exception then
    if sqlerrm<>'CUSTOMER_HOLD_DEPARTURE_CHANGED' then raise; end if;
  end;
  if has_table_privilege('anon','public.inventory_customer_holds','SELECT')
     or has_table_privilege('authenticated','public.inventory_customer_holds','SELECT')
     or has_function_privilege('authenticated','public.inventory_customer_close_hold_v1(uuid,uuid,text,text,text)','EXECUTE') then
    raise exception 'TEST_HOLD_PRIVILEGES';
  end if;
  begin
    update public.booking_carts set status='PaymentPending' where id=cart;
    raise exception 'TEST_EXPECTED_PAYMENT_GUARD';
  exception when raise_exception then
    if sqlerrm<>'CUSTOMER_HOLD_PAYMENT_INTEGRATION_REQUIRED' then raise; end if;
  end;
  begin
    perform public.inventory_customer_close_hold_v1(hold_id,cart,'IC07-OTHER',null,'RELEASE');
    raise exception 'TEST_EXPECTED_RELEASE_DENIED';
  exception when raise_exception then
    if sqlerrm<>'CUSTOMER_HOLD_ACCESS_DENIED' then raise; end if;
  end;
  begin
    perform public.inventory_customer_close_hold_v1(hold_id,cart,null,null,'EXPIRE');
    raise exception 'TEST_EXPECTED_NOT_EXPIRED';
  exception when raise_exception then
    if sqlerrm<>'CUSTOMER_HOLD_NOT_EXPIRED' then raise; end if;
  end;
  perform public.inventory_customer_close_hold_v1(hold_id,cart,'IC07-OWNER',null,'RELEASE');
  perform public.inventory_customer_close_hold_v1(hold_id,cart,'IC07-OWNER',null,'RELEASE');
  select count(*) into n from public.inventory_dated_inventory where id=departure and held=0 and sold=0 and available=2;
  if n<>1 then raise exception 'TEST_RELEASE_IDEMPOTENCY'; end if;
  select updated_at into rev_departure from public.inventory_dated_inventory where id=departure;
  perform public.inventory_customer_create_hold_v1(hold2,cart,entity,departure,'IC07-OWNER',null,1,25,'USD',rev_cart,rev_entity,rev_departure,'IC07-OFFER',null);
  update public.inventory_customer_holds set created_at=clock_timestamp()-interval '2 minutes',expires_at=clock_timestamp()-interval '1 minute' where id=hold2;
  perform public.inventory_customer_close_hold_v1(hold2,cart,null,null,'EXPIRE');
  perform public.inventory_customer_close_hold_v1(hold2,cart,null,null,'EXPIRE');
  select count(*) into n from public.inventory_dated_inventory where id=departure and held=0 and sold=0 and available=2;
  if n<>1 then raise exception 'TEST_EXPIRY_IDEMPOTENCY'; end if;
end;
$test$;
rollback;
