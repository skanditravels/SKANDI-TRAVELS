-- Replace only the existing confirmed-cart trigger function from 20261209233000.
-- No backfill. Mixed packages keep their flight order as primary. Each hotel
-- component records its own supplier. Keep the same trigger and execution grants.
begin;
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
  stay_supplier text := case when stay->>'provider'='Nuitee' and stay->>'id' ~ '^ntb_[ls]_[A-Za-z0-9_-]+$'
                             then 'NUITEE' else 'DUFFEL' end;
  primary_supplier text;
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

  primary_supplier := case when product_type_value='HOTEL_ONLY' then stay_supplier else 'DUFFEL' end;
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
      where supplier=primary_supplier and supplier_order_id=supplier_order for update;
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
    primary_supplier, supplier_order, supplier_ref,
    nullif(p->>'paymentIntentId',''),
    case when nullif(air->>'id','') is not null then 'pending' else 'not_applicable' end,
    jsonb_strip_nulls(jsonb_build_object(
      'cartId', new.cart_id,
      'provider',primary_supplier,
      'productType',product_type_value,
      'airOrder',case when nullif(air->>'id','') is not null then jsonb_build_object('id',air->>'id','bookingReference',air->>'bookingReference','status',air->>'status','updatedAt',air->>'updatedAt','cancelledAt',air->>'cancelledAt','slices',air->'slices','totalCurrency',air->>'totalCurrency') else null end,
      'stayBooking',case when nullif(stay->>'id','') is not null then jsonb_build_object('id',stay->>'id','provider',stay_supplier,'reference',stay->>'reference','status',stay->>'status','checkInDate',stay->>'checkInDate','checkOutDate',stay->>'checkOutDate') else null end,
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
    supplier=excluded.supplier,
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
    stay_title := coalesce(nullif(stay#>>'{accommodation,name}',''),nullif(p#>>'{stayQuote,accommodation,name}',''),nullif(p#>>'{stay,quote,accommodation,name}',''),'Hotel');
    if exists(select 1 from public.altea_booking_components where booking_id=booking_uuid and supplier=stay_supplier and supplier_reference=stay->>'id') then
      update public.altea_booking_components
      set component_type='HOTEL',
          status=upper(coalesce(stay->>'status','CONFIRMED')),
          title=stay_title,
          currency=coalesce(nullif(stay->>'totalCurrency',''),nullif(stay->>'total_currency',''),new.currency,'USD'),
          unit_amount=coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),
          total_amount=coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),
          updated_at=now(),
          payload=coalesce(payload,'{}'::jsonb)||jsonb_strip_nulls(jsonb_build_object('provider',stay_supplier,'reference',stay->>'reference','checkInDate',stay->>'checkInDate','checkOutDate',stay->>'checkOutDate'))
      where booking_id=booking_uuid and supplier=stay_supplier and supplier_reference=stay->>'id';
    else
      insert into public.altea_booking_components(booking_id,component_type,supplier,supplier_reference,title,status,quantity,currency,unit_amount,total_amount,payload)
      values(booking_uuid,'HOTEL',stay_supplier,stay->>'id',stay_title,upper(coalesce(stay->>'status','CONFIRMED')),1,coalesce(nullif(stay->>'totalCurrency',''),nullif(stay->>'total_currency',''),new.currency,'USD'),coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),coalesce(nullif(stay->>'totalAmount','')::numeric,nullif(stay->>'total_amount','')::numeric,new.total,0),
        jsonb_strip_nulls(jsonb_build_object('provider',stay_supplier,'reference',stay->>'reference','checkInDate',stay->>'checkInDate','checkOutDate',stay->>'checkOutDate')));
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
  values(booking_uuid,supplier_ref,'CUSTOMER_'||primary_supplier||'_BOOKING_SYNC',
    jsonb_build_object('cartId',new.cart_id,'productType',product_type_value,'hotelSupplier',case when stay->>'id' is not null then stay_supplier end),primary_supplier,now());

  insert into public.altea_sync_events(source_system,event_type,entity_type,entity_id,status,message,payload)
  values ('CUSTOMER_BOOKING','CONFIRMED_CART_SYNC','BOOKING',booking_uuid::text,'success','Confirmed cart synchronized',jsonb_build_object('cartId',new.cart_id));
  return new;
end;
$function$;
revoke execute on function public.sync_confirmed_booking_cart_to_altea() from public, anon, authenticated;
commit;
