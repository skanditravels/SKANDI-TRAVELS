-- Reservations integrity: preserve the deployed confirmed-cart handoff.
-- Apply in staging first; no automatic backfill or modification of existing bookings.
-- Fail closed on duplicate cart identities rather than silently merging reservations.
create unique index if not exists ux_altea_bookings_cart_identity
  on public.altea_bookings(cart_id) where nullif(btrim(cart_id),'') is not null;

CREATE OR REPLACE FUNCTION public.sync_confirmed_booking_cart_to_altea()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p jsonb := coalesce(new.payload, '{}'::jsonb);
  s jsonb := coalesce(p->'search', '{}'::jsonb);
  air jsonb := coalesce(p->'airOrder', '{}'::jsonb);
  stay jsonb := coalesce(p->'stayBooking', '{}'::jsonb);
  car jsonb := coalesce(p->'carBooking', '{}'::jsonb);
  travelers jsonb := coalesce(p->'travelers', '[]'::jsonb);
  product text := upper(coalesce(p->>'productType', ''));
  booking_ref text;
  booking_uuid uuid;
  existing_booking public.altea_bookings%ROWTYPE;
  payment jsonb := coalesce(p->'payment', '{}'::jsonb);
  product_type_value text;
  supplier_order text;
  supplier_ref text;
  payment_status_value text;
  traveler jsonb;
  matched_provider_passenger text;
  matched_passenger_ref text;
  i integer := 0;
  pax_type_value text;
  stay_title text;
  car_title text;
begin
  if lower(coalesce(new.status, '')) <> 'confirmed' then
    return new;
  end if;

  booking_ref := nullif(coalesce(
    p->>'bookingReference',
    air->>'bookingReference',
    stay->>'reference',
    car->>'reference',
    new.cart_id
  ), '');
  if booking_ref is null then return new; end if;

  product_type_value := case
    when product in ('PACKAGE','SIGNATUREPACKAGE','HOLIDAY','FLIGHT + HOTEL','MIXED_PACKAGE','CHARTER_PACKAGE') then
      case when product='CHARTER_PACKAGE' then 'CHARTER_PACKAGE' else 'MIXED_PACKAGE' end
    when product in ('HOTEL_ONLY','STAY','HOTEL') or (product like '%HOTEL%' and product not like '%FLIGHT%') then 'HOTEL_ONLY'
    when product in ('CAR_RENTAL_ONLY','CAR') or product like '%CAR%' then 'CAR_RENTAL_ONLY'
    when product='TRANSFER_ONLY' then 'TRANSFER_ONLY'
    when product='EXCURSION_ONLY' then 'EXCURSION_ONLY'
    else 'FLIGHT_ONLY'
  end;

  supplier_order := nullif(coalesce(air->>'id', stay->>'id', car->>'id'), '');
  supplier_ref := nullif(coalesce(air->>'bookingReference', stay->>'reference', car->>'reference'), '');
  -- The provider order ID and a Stripe intent ID do not prove customer settlement.
  -- Only the server-confirmed capture state or explicit supported supplier arrangement qualifies.
  payment_status_value := case
    when payment->>'status'='succeeded'
      and nullif(payment->>'capturedAt','') is not null
      and nullif(p->>'paymentIntentId','') is not null
      and payment->>'paymentIntentId'=p->>'paymentIntentId' then 'paid'
    when product_type_value='CAR_RENTAL_ONLY' and payment->>'provider'='Duffel'
      and payment->>'paymentType'='postpaid' and payment->>'status'='pay_at_supplier' then 'pay_at_supplier'
    when product_type_value='CAR_RENTAL_ONLY' and payment->>'provider'='Duffel'
      and payment->>'paymentType'='guarantee' and payment->>'status'='guaranteed_at_supplier' then 'guaranteed_at_supplier'
    when product_type_value='CAR_RENTAL_ONLY' and payment->>'provider'='Duffel'
      and payment->>'status'='supplier_card_confirmed' then 'supplier_card_confirmed'
    else 'unpaid'
  end;

  -- Serialize retries by the stable cart and provider identity, not the airline locator.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('altea-cart:'||new.cart_id,0));
  if supplier_order is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('altea-provider:'||supplier_order,0));
  end if;
  select * into existing_booking from public.altea_bookings
    where cart_id=new.cart_id for update;
  if existing_booking.id is null and supplier_order is not null then
    select * into existing_booking from public.altea_bookings
      where supplier='DUFFEL' and supplier_order_id=supplier_order for update;
  end if;
  if existing_booking.id is not null then
    if (nullif(existing_booking.cart_id,'') is not null and existing_booking.cart_id<>new.cart_id)
       or (existing_booking.supplier_order_id is not null and supplier_order is not null
           and existing_booking.supplier_order_id<>supplier_order) then
      raise exception 'ALTEA_BOOKING_IDENTITY_CONFLICT';
    end if;
    booking_ref:=existing_booking.booking_reference;
  elsif exists(select 1 from public.altea_bookings b where b.booking_reference=booking_ref) then
    -- A supplier locator is not a unique global reservation identifier.
    -- Keep the locator in pnr_locator and choose the cart identity for the internal reference.
    booking_ref:=new.cart_id;
    if exists(select 1 from public.altea_bookings b where b.booking_reference=booking_ref) then
      raise exception 'ALTEA_BOOKING_REFERENCE_CONFLICT';
    end if;
  end if;

  insert into public.altea_bookings (
    booking_reference, cart_id, pnr_locator, booking_type, product_type,
    customer_member_id, customer_email, customer_name,
    status, payment_status, fulfillment_status,
    origin, destination, departure_date, return_date,
    currency, total_amount, tax_amount,
    source_page, source_channel,
    supplier, supplier_order_id, supplier_booking_reference,
    payment_reference, ticketing_status, payload, created_at, updated_at
  ) values (
    booking_ref, new.cart_id, supplier_ref, 'CONFIRMED', product_type_value,
    new.member_id, new.email,
    nullif(trim(concat_ws(' ', travelers->0->>'givenName', travelers->0->>'familyName')), ''),
    case when air->>'status'='cancelled' then case when product_type_value='FLIGHT_ONLY' then 'cancelled' else 'warning' end else 'confirmed' end, payment_status_value, 'confirmed',
    nullif(upper(s->>'origin'), ''), nullif(upper(s->>'destination'), ''),
    nullif(s->>'departureDate', '')::date, nullif(s->>'returnDate', '')::date,
    coalesce(new.currency,'USD'), coalesce(new.total,0), coalesce(new.taxes,0),
    'customer-booking', coalesce(new.source,'customer'),
    'DUFFEL', supplier_order, supplier_ref,
    nullif(p->>'paymentIntentId',''),
    case when nullif(air->>'id','') is not null then 'pending' else 'not_applicable' end,
    jsonb_strip_nulls(jsonb_build_object(
      'cartId', new.cart_id,
      'provider','DUFFEL',
      'productType',product_type_value,
      'airOrder',case when nullif(air->>'id','') is not null then jsonb_build_object('id',air->>'id','bookingReference',air->>'bookingReference','status',air->>'status','updatedAt',air->>'updatedAt','cancelledAt',air->>'cancelledAt','slices',air->'slices','totalCurrency',air->>'totalCurrency') else null end,
      'stayBooking',case when nullif(stay->>'id','') is not null then jsonb_build_object('id',stay->>'id','reference',stay->>'reference','status',stay->>'status','checkInDate',stay->>'checkInDate','checkOutDate',stay->>'checkOutDate') else null end,
      'carBooking',case when nullif(car->>'id','') is not null then jsonb_build_object('id',car->>'id','reference',car->>'reference','status',car->>'status','paymentType',car->>'paymentType','pickupDate',car->>'pickupDate','dropoffDate',car->>'dropoffDate') else null end
    )),
    coalesce(new.created_at,now()), now()
  )
  on conflict (booking_reference) do update set
    cart_id=excluded.cart_id,
    pnr_locator=coalesce(excluded.pnr_locator,altea_bookings.pnr_locator),
    product_type=excluded.product_type,
    customer_member_id=coalesce(excluded.customer_member_id,altea_bookings.customer_member_id),
    customer_email=coalesce(excluded.customer_email,altea_bookings.customer_email),
    customer_name=coalesce(excluded.customer_name,altea_bookings.customer_name),
    status=case when altea_bookings.status in ('cancelled','ticketed','warning') and excluded.status='confirmed' then altea_bookings.status else excluded.status end,
    payment_status=case when excluded.payment_status='unpaid' and altea_bookings.payment_status<>'unpaid' then altea_bookings.payment_status else excluded.payment_status end,
    fulfillment_status=altea_bookings.fulfillment_status,
    origin=coalesce(excluded.origin,altea_bookings.origin),
    destination=coalesce(excluded.destination,altea_bookings.destination),
    departure_date=coalesce(excluded.departure_date,altea_bookings.departure_date),
    return_date=coalesce(excluded.return_date,altea_bookings.return_date),
    currency=excluded.currency,
    total_amount=excluded.total_amount,
    tax_amount=excluded.tax_amount,
    supplier='DUFFEL',
    supplier_order_id=coalesce(excluded.supplier_order_id,altea_bookings.supplier_order_id),
    supplier_booking_reference=coalesce(excluded.supplier_booking_reference,altea_bookings.supplier_booking_reference),
    payment_reference=coalesce(excluded.payment_reference,altea_bookings.payment_reference),
    ticketing_status=case when altea_bookings.ticketing_status in ('issued','ticketed') then altea_bookings.ticketing_status else excluded.ticketing_status end,
    payload=coalesce(altea_bookings.payload,'{}'::jsonb)||excluded.payload,
    updated_at=now()
  where (nullif(altea_bookings.cart_id,'') is null or altea_bookings.cart_id=excluded.cart_id)
    and (altea_bookings.supplier_order_id is null or excluded.supplier_order_id is null or altea_bookings.supplier_order_id=excluded.supplier_order_id)
  returning id into booking_uuid;
  if booking_uuid is null then raise exception 'ALTEA_BOOKING_IDENTITY_CONFLICT'; end if;

  if nullif(stay->>'id','') is not null then
    stay_title := coalesce(nullif(p#>>'{stay,quote,accommodation,name}',''),'Hotel');
    if exists(select 1 from public.altea_booking_components where booking_id=booking_uuid and supplier='DUFFEL' and supplier_reference=stay->>'id') then
      update public.altea_booking_components
      set component_type='HOTEL',
          status=upper(coalesce(stay->>'status','CONFIRMED')),
          title=stay_title,
          currency=coalesce(nullif(stay->>'totalCurrency',''),nullif(stay->>'total_currency',''),new.currency,'USD'),
          unit_amount=coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),
          total_amount=coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),
          updated_at=now(),
          payload=coalesce(payload,'{}'::jsonb)||jsonb_strip_nulls(jsonb_build_object('reference',stay->>'reference','checkInDate',stay->>'checkInDate','checkOutDate',stay->>'checkOutDate'))
      where booking_id=booking_uuid and supplier='DUFFEL' and supplier_reference=stay->>'id';
    else
      insert into public.altea_booking_components(booking_id,component_type,supplier,supplier_reference,title,status,quantity,currency,unit_amount,total_amount,payload)
      values(booking_uuid,'HOTEL','DUFFEL',stay->>'id',stay_title,upper(coalesce(stay->>'status','CONFIRMED')),1,coalesce(nullif(stay->>'totalCurrency',''),nullif(stay->>'total_currency',''),new.currency,'USD'),coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),
        jsonb_strip_nulls(jsonb_build_object('reference',stay->>'reference','checkInDate',stay->>'checkInDate','checkOutDate',stay->>'checkOutDate')));
    end if;
  end if;

  if nullif(car->>'id','') is not null then
    car_title := coalesce(nullif(trim(concat_ws(' · ',car->>'carName',car->>'supplierName')),''),'Car Rental');
    if exists(select 1 from public.altea_booking_components where booking_id=booking_uuid and supplier='DUFFEL' and supplier_reference=car->>'id') then
      update public.altea_booking_components
      set component_type='CAR_RENTAL',
          status=upper(coalesce(car->>'status','CONFIRMED')),
          title=car_title,
          currency=coalesce(new.currency,'USD'),
          unit_amount=coalesce(new.total,0),
          total_amount=coalesce(new.total,0),
          updated_at=now(),
          payload=coalesce(payload,'{}'::jsonb)||jsonb_strip_nulls(jsonb_build_object('reference',car->>'reference','paymentType',car->>'paymentType','pickupDate',car->>'pickupDate','dropoffDate',car->>'dropoffDate'))
      where booking_id=booking_uuid and supplier='DUFFEL' and supplier_reference=car->>'id';
    else
      insert into public.altea_booking_components(booking_id,component_type,supplier,supplier_reference,title,status,quantity,currency,unit_amount,total_amount,payload)
      values(booking_uuid,'CAR_RENTAL','DUFFEL',car->>'id',car_title,upper(coalesce(car->>'status','CONFIRMED')),1,coalesce(new.currency,'USD'),coalesce(new.total,0),coalesce(new.total,0),
        jsonb_strip_nulls(jsonb_build_object('reference',car->>'reference','paymentType',car->>'paymentType','pickupDate',car->>'pickupDate','dropoffDate',car->>'dropoffDate')));
    end if;
  end if;

  if jsonb_typeof(travelers)='array' then
    for traveler in select * from jsonb_array_elements(travelers)
    loop
      i := i+1;
      pax_type_value := upper(coalesce(traveler->>'paxType',traveler->>'type','ADT'));
      if pax_type_value not in ('ADT','CHD','INF','YTH','SRC') then pax_type_value:='ADT'; end if;
      matched_provider_passenger:=null;
      matched_passenger_ref:=null;
      if jsonb_typeof(air->'passengers')='array' then
        select case when count(*)=1 then min(x->>'id') end into matched_provider_passenger
          from jsonb_array_elements(air->'passengers') x
          where lower(btrim(x->>'givenName'))=lower(btrim(coalesce(traveler->>'givenName',traveler->>'firstName',traveler->>'first_name')))
            and lower(btrim(x->>'familyName'))=lower(btrim(coalesce(traveler->>'familyName',traveler->>'lastName',traveler->>'last_name')))
            and nullif(x->>'bornOn','')=nullif(coalesce(traveler->>'dateOfBirth',traveler->>'bornOn',traveler->>'birthDate'),'');
      end if;
      if matched_provider_passenger is not null then
        select passenger_ref into matched_passenger_ref from public.altea_passengers
          where booking_id=booking_uuid and supplier_passenger_id=matched_provider_passenger;
      end if;
      insert into public.altea_passengers(
        booking_id,passenger_ref,pax_type,first_name,last_name,display_name,
        gender,date_of_birth,nationality,apis_status,document_status,checkin_status,supplier_passenger_id,payload
      ) values(
        booking_uuid,coalesce(matched_passenger_ref,'PAX'||i),pax_type_value,
        coalesce(traveler->>'givenName',traveler->>'firstName',traveler->>'first_name'),
        coalesce(traveler->>'familyName',traveler->>'lastName',traveler->>'last_name'),
        trim(concat_ws(' ',coalesce(traveler->>'givenName',traveler->>'firstName',traveler->>'first_name'),coalesce(traveler->>'familyName',traveler->>'lastName',traveler->>'last_name'))),
        coalesce(traveler->>'gender',traveler->>'sex'),
        nullif(coalesce(traveler->>'dateOfBirth',traveler->>'bornOn',traveler->>'birthDate'),'')::date,
        coalesce(traveler->>'nationality',traveler->>'nationalityCode'),
        case when nullif(air->>'id','') is not null then 'pending' else 'not_started' end,
        'not_checked','not_checked_in',matched_provider_passenger,'{}'::jsonb
      )
      on conflict (booking_id,passenger_ref) where passenger_ref is not null do update set
        pax_type=excluded.pax_type,
        first_name=excluded.first_name,
        last_name=excluded.last_name,
        display_name=excluded.display_name,
        gender=excluded.gender,
        date_of_birth=excluded.date_of_birth,
        nationality=excluded.nationality,
        supplier_passenger_id=coalesce(excluded.supplier_passenger_id,altea_passengers.supplier_passenger_id),
        updated_at=now();
    end loop;
  end if;

  insert into public.customer_profiles_booking_links(member_id,booking_reference,last_name,status,linked_at,payload,booking_id,link_source,verified_at)
  select new.member_id,booking_ref,nullif(coalesce(travelers->0->>'familyName',travelers->0->>'lastName',travelers->0->>'last_name'),''),
         'Linked',now(),'{}'::jsonb,booking_uuid,'confirmed_cart_trigger',now()
  where new.member_id is not null and new.member_id<>''
  on conflict do nothing;

  insert into public.altea_pnr_history(booking_id,pnr_locator,event_type,payload,supplier,created_at)
  values(booking_uuid,supplier_ref,'CUSTOMER_DUFFEL_BOOKING_SYNC',jsonb_build_object('cartId',new.cart_id,'productType',product_type_value),'DUFFEL',now());

  insert into public.altea_sync_events(source_system,event_type,entity_type,entity_id,status,message,payload)
  values ('CUSTOMER_BOOKING','CONFIRMED_CART_SYNC','BOOKING',booking_uuid::text,'success','Confirmed cart synchronized',jsonb_build_object('cartId',new.cart_id));
  return new;
end;
$function$;
revoke execute on function public.sync_confirmed_booking_cart_to_altea() from public, anon, authenticated;

-- Project provider-owned flight segments from either canonical staff order or confirmed cart.
-- Segment identity is scoped to the PNR and exact provider order/segment, not marketing flight number.
create unique index if not exists ux_altea_segments_duffel_projection
  on public.altea_segments(booking_id,segment_ref)
  where segment_type='flight' and payload->>'source'='DUFFEL_ORDER_SYNC';

create or replace function public.project_altea_duffel_flight_segments()
returns trigger language plpgsql security invoker set search_path='' as $projection$
declare
  air jsonb;
  seg jsonb;
  slice jsonb;
  segment_key text;
  current_keys text[] := array[]::text[];
  order_id text;
  order_status text;
  source_updated text;
  prior_updated text;
  segment_status text;
begin
  if tg_op='INSERT' then
    air:=coalesce(new.payload->'duffelOrder',new.payload->'airOrder');
  elsif (new.payload->'duffelOrder') is distinct from (old.payload->'duffelOrder') then
    air:=new.payload->'duffelOrder';
  elsif (new.payload->'airOrder') is distinct from (old.payload->'airOrder') then
    air:=new.payload->'airOrder';
  else return new;
  end if;
  order_id:=nullif(air->>'id','');
  if order_id is null or new.supplier is distinct from 'DUFFEL' or new.supplier_order_id is distinct from order_id then return new; end if;
  order_status:=lower(coalesce(air->>'status',''));
  source_updated:=nullif(air->>'updatedAt','');
  select max(payload->>'orderUpdatedAt') into prior_updated
    from public.altea_segments where booking_id=new.id and payload->>'source'='DUFFEL_ORDER_SYNC'
    and payload->>'orderId'=order_id;
  if source_updated is not null and prior_updated is not null and source_updated::timestamptz<prior_updated::timestamptz then
    raise exception 'ALTEA_SUPPLIER_SNAPSHOT_STALE';
  end if;
  if order_status='cancelled' then
    update public.altea_segments set status='cancelled',
      payload=payload||jsonb_build_object('orderUpdatedAt',source_updated)
      where booking_id=new.id and payload->>'source'='DUFFEL_ORDER_SYNC'
        and payload->>'orderId'=order_id and status not in ('flown','noshow','refunded');
    return new;
  end if;
  if order_status not in ('confirmed','active','ticketed','held','pending') then return new; end if;
  segment_status:=case when order_status in ('held','pending') then 'holding' else 'confirmed' end;
  if jsonb_typeof(air->'slices') is distinct from 'array' then return new; end if;
  if jsonb_array_length(air->'slices')=0 then return new; end if;
  -- A partially populated supplier snapshot must not cancel existing segments.
  for slice in select value from jsonb_array_elements(air->'slices') loop
    if jsonb_typeof(slice->'segments') is distinct from 'array' then return new; end if;
    if jsonb_array_length(slice->'segments')=0 then return new; end if;
    for seg in select value from jsonb_array_elements(slice->'segments') loop
      if nullif(seg->>'id','') is null then return new; end if;
    end loop;
  end loop;
  for slice in select value from jsonb_array_elements(air->'slices') loop
    for seg in select value from jsonb_array_elements(slice->'segments') loop
      segment_key:=order_id||':'||(seg->>'id');
      current_keys:=array_append(current_keys,segment_key);
      insert into public.altea_segments(booking_id,segment_type,segment_ref,supplier_code,supplier_name,status,origin,destination,start_date,end_date,start_time,end_time,flight_number,cabin_class,currency,unit_amount,total_amount,payload)
      values(new.id,'flight',segment_key,
        coalesce(seg#>>'{marketingCarrier,iataCode}',seg#>>'{marketing_carrier,iata_code}'),
        coalesce(seg#>>'{marketingCarrier,name}',seg#>>'{marketing_carrier,name}'),
        segment_status,
        coalesce(seg#>>'{origin,iataCode}',seg#>>'{origin,iata_code}'),
        coalesce(seg#>>'{destination,iataCode}',seg#>>'{destination,iata_code}'),
        nullif(left(coalesce(seg->>'departingAt',seg->>'departing_at'),10),'')::date,
        nullif(left(coalesce(seg->>'arrivingAt',seg->>'arriving_at'),10),'')::date,
        nullif(substring(coalesce(seg->>'departingAt',seg->>'departing_at') from 12 for 8),''),
        nullif(substring(coalesce(seg->>'arrivingAt',seg->>'arriving_at') from 12 for 8),''),
        nullif(concat(coalesce(seg#>>'{marketingCarrier,iataCode}',seg#>>'{marketing_carrier,iata_code}'),coalesce(seg->>'marketingFlightNumber',seg->>'marketing_carrier_flight_number')),''),
        coalesce(seg#>>'{passengers,0,cabinClass}',seg#>>'{passengers,0,cabin_class}'),
        coalesce(air->>'totalCurrency',new.currency),null,null,
        jsonb_strip_nulls(jsonb_build_object('source','DUFFEL_ORDER_SYNC','orderId',order_id,'providerSegmentId',seg->>'id','orderUpdatedAt',source_updated,'departingAt',coalesce(seg->>'departingAt',seg->>'departing_at'),'arrivingAt',coalesce(seg->>'arrivingAt',seg->>'arriving_at'))))
      on conflict(booking_id,segment_ref) where segment_type='flight' and payload->>'source'='DUFFEL_ORDER_SYNC'
      do update set supplier_code=excluded.supplier_code,supplier_name=excluded.supplier_name,
        status=case when altea_segments.status in ('flown','noshow','refunded') then altea_segments.status else excluded.status end,
        origin=excluded.origin,destination=excluded.destination,start_date=excluded.start_date,end_date=excluded.end_date,
        start_time=excluded.start_time,end_time=excluded.end_time,flight_number=excluded.flight_number,cabin_class=excluded.cabin_class,
        currency=excluded.currency,payload=altea_segments.payload||excluded.payload,updated_at=now();
    end loop;
  end loop;
  update public.altea_segments set status='cancelled',updated_at=now()
    where booking_id=new.id and payload->>'source'='DUFFEL_ORDER_SYNC' and payload->>'orderId'=order_id
      and not(segment_ref=any(current_keys)) and status not in ('flown','noshow','refunded');
  return new;
end
$projection$;
revoke execute on function public.project_altea_duffel_flight_segments() from public, anon, authenticated;
drop trigger if exists trg_altea_duffel_flight_projection on public.altea_bookings;
create trigger trg_altea_duffel_flight_projection after insert or update of payload on public.altea_bookings
for each row execute function public.project_altea_duffel_flight_segments();

-- A supplier refresh writes the master PNR, provider-owned passengers, projected
-- flight segments and audit receipt in one transaction. No browser-facing grant.
-- The Wix server passes only the authenticated, provider-retrieved snapshot.
create unique index if not exists ux_altea_passengers_supplier_identity
  on public.altea_passengers(booking_id,supplier_passenger_id)
  where nullif(btrim(supplier_passenger_id),'') is not null;

create or replace function public.altea_sync_duffel_order_v1(
  p_expected_id uuid,p_expected_updated_at timestamptz,p_booking jsonb,
  p_passengers jsonb,p_actor uuid,p_event_type text
) returns jsonb language plpgsql security invoker set search_path='' as $sync$
declare
  incoming public.altea_bookings%rowtype;
  existing public.altea_bookings%rowtype;
  passenger public.altea_passengers%rowtype;
  matched public.altea_passengers%rowtype;
  passenger_input jsonb;
  booking_id_value uuid;
  order_id_value text;
  matches integer;
begin
  incoming:=jsonb_populate_record(null::public.altea_bookings,p_booking);
  order_id_value:=incoming.supplier_order_id;
  if incoming.supplier is distinct from 'DUFFEL'
     or order_id_value is null or order_id_value !~ '^ord_[A-Za-z0-9_]+$'
     or incoming.payload#>>'{duffelOrder,id}' is distinct from order_id_value
     or jsonb_typeof(p_passengers) is distinct from 'array'
     or p_event_type not in ('DUFFEL_ORDER_SYNCED','DUFFEL_ORDER_CREATED','DUFFEL_ORDER_RECOVERED','DUFFEL_ORDER_RETRIEVED','DUFFEL_ORDER_CANCELLED','DUFFEL_ORDER_CHANGED') then
    raise exception 'ALTEA_SUPPLIER_SNAPSHOT_INVALID';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('altea-provider:'||order_id_value,0));
  select * into existing from public.altea_bookings where supplier='DUFFEL' and supplier_order_id=order_id_value for update;
  if existing.id is distinct from p_expected_id or (existing.id is not null and existing.updated_at is distinct from p_expected_updated_at) then
    raise exception 'ALTEA_BOOKING_CHANGED';
  end if;
  if existing.id is null then
    if incoming.booking_reference is distinct from 'DUF-'||order_id_value or incoming.product_type is distinct from 'FLIGHT_ONLY'
       or incoming.payment_status is distinct from 'unpaid' then raise exception 'ALTEA_BOOKING_IDENTITY_CONFLICT'; end if;
    insert into public.altea_bookings(booking_reference,pnr_locator,booking_type,product_type,customer_email,customer_name,status,payment_status,fulfillment_status,origin,destination,departure_date,return_date,currency,total_amount,source_page,source_channel,assigned_agent_user_id,created_by_agent_user_id,supplier,supplier_order_id,supplier_booking_reference,supplier_offer_id,ticketing_status,payload)
    values(incoming.booking_reference,incoming.pnr_locator,incoming.booking_type,incoming.product_type,incoming.customer_email,incoming.customer_name,incoming.status,incoming.payment_status,incoming.fulfillment_status,incoming.origin,incoming.destination,incoming.departure_date,incoming.return_date,incoming.currency,incoming.total_amount,incoming.source_page,incoming.source_channel,p_actor,p_actor,incoming.supplier,order_id_value,incoming.supplier_booking_reference,incoming.supplier_offer_id,incoming.ticketing_status,incoming.payload)
    returning id into booking_id_value;
  else
    if incoming.booking_reference is distinct from existing.booking_reference or incoming.product_type is distinct from existing.product_type
       or incoming.payment_status is distinct from existing.payment_status then raise exception 'ALTEA_MASTER_OWNERSHIP_CONFLICT'; end if;
    update public.altea_bookings set
      pnr_locator=coalesce(incoming.pnr_locator,existing.pnr_locator),status=incoming.status,
      origin=incoming.origin,destination=incoming.destination,departure_date=incoming.departure_date,return_date=incoming.return_date,
      currency=incoming.currency,total_amount=incoming.total_amount,
      supplier_booking_reference=coalesce(incoming.supplier_booking_reference,existing.supplier_booking_reference),
      supplier_offer_id=coalesce(incoming.supplier_offer_id,existing.supplier_offer_id),
      ticketing_status=incoming.ticketing_status,payload=incoming.payload,updated_at=now()
      where id=existing.id returning id into booking_id_value;
  end if;

  for passenger_input in select value from jsonb_array_elements(p_passengers) loop
    passenger:=jsonb_populate_record(null::public.altea_passengers,passenger_input);
    if nullif(passenger.supplier_passenger_id,'') is null then raise exception 'ALTEA_PASSENGER_ID_REQUIRED'; end if;
    select * into matched from public.altea_passengers
      where booking_id=booking_id_value and supplier_passenger_id=passenger.supplier_passenger_id for update;
    if matched.id is null and passenger.date_of_birth is not null and passenger.first_name is not null and passenger.last_name is not null then
      select count(*) into matches from public.altea_passengers where booking_id=booking_id_value
        and supplier_passenger_id is null and lower(btrim(first_name))=lower(btrim(passenger.first_name))
        and lower(btrim(last_name))=lower(btrim(passenger.last_name)) and date_of_birth=passenger.date_of_birth;
      if matches>1 then raise exception 'ALTEA_PASSENGER_LINK_REVIEW_REQUIRED'; end if;
      if matches=1 then
        select * into matched from public.altea_passengers where booking_id=booking_id_value
          and supplier_passenger_id is null and lower(btrim(first_name))=lower(btrim(passenger.first_name))
          and lower(btrim(last_name))=lower(btrim(passenger.last_name)) and date_of_birth=passenger.date_of_birth for update;
      end if;
    end if;
    if matched.id is null then
      if existing.id is not null and exists(select 1 from public.altea_passengers where booking_id=booking_id_value and supplier_passenger_id is null) then
        raise exception 'ALTEA_PASSENGER_LINK_REVIEW_REQUIRED';
      end if;
      insert into public.altea_passengers(booking_id,passenger_ref,supplier_passenger_id,pax_type,first_name,last_name,display_name,gender,date_of_birth,nationality,apis_status)
        values(booking_id_value,passenger.supplier_passenger_id,passenger.supplier_passenger_id,
        case when passenger.pax_type in ('ADT','CHD','INF','YTH','SRC') then passenger.pax_type else 'ADT' end,
        passenger.first_name,passenger.last_name,trim(concat_ws(' ',passenger.first_name,passenger.last_name)),
        passenger.gender,passenger.date_of_birth,passenger.nationality,'pending');
    else
      update public.altea_passengers set supplier_passenger_id=passenger.supplier_passenger_id,
        first_name=coalesce(passenger.first_name,matched.first_name),last_name=coalesce(passenger.last_name,matched.last_name),
        display_name=trim(concat_ws(' ',coalesce(passenger.first_name,matched.first_name),coalesce(passenger.last_name,matched.last_name))),
        gender=coalesce(passenger.gender,matched.gender),date_of_birth=coalesce(passenger.date_of_birth,matched.date_of_birth),
        nationality=coalesce(passenger.nationality,matched.nationality),
        pax_type=case when passenger.pax_type in ('ADT','CHD','INF','YTH','SRC') then passenger.pax_type else matched.pax_type end,
        updated_at=now() where id=matched.id;
    end if;
  end loop;
  insert into public.altea_pnr_history(booking_id,pnr_locator,event_type,payload,created_by_agent_user_id,supplier)
    values(booking_id_value,incoming.pnr_locator,p_event_type,jsonb_build_object('supplierOrderId',order_id_value),p_actor,'DUFFEL');
  insert into public.altea_sync_events(source_system,event_type,entity_type,entity_id,status,message,payload,created_by_agent_user_id)
    values('DUFFEL',p_event_type,'BOOKING',booking_id_value::text,'success','Supplier PNR transaction persisted',jsonb_build_object('supplierOrderId',order_id_value),p_actor);
  return jsonb_build_object('booking_id',booking_id_value,'supplier_order_id',order_id_value);
end
$sync$;
revoke execute on function public.altea_sync_duffel_order_v1(uuid,timestamptz,jsonb,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.altea_sync_duffel_order_v1(uuid,timestamptz,jsonb,jsonb,uuid,text) to service_role;

-- Used before new supplier writes by the Wix facade; only the server can call it.
create or replace function public.altea_reservation_sync_ready_v1()
returns boolean language sql stable security invoker set search_path='' as $ready$
  select pg_catalog.to_regprocedure('public.altea_sync_duffel_order_v1(uuid,timestamptz,jsonb,jsonb,uuid,text)') is not null
    and exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.altea_bookings'::regclass and tgname='trg_altea_duffel_flight_projection' and tgenabled in ('O','A'))
    and exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.booking_carts'::regclass and tgname='booking_carts_sync_confirmed_to_altea_trg' and tgenabled in ('O','A'));
$ready$;
revoke execute on function public.altea_reservation_sync_ready_v1() from public,anon,authenticated;
grant execute on function public.altea_reservation_sync_ready_v1() to service_role;
