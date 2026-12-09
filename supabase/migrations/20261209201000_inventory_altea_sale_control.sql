-- Applies to services that an authorized employee explicitly enrolls through
-- Inventory Control sales actions. Existing reservations remain serviceable.
begin;

create function public.inventory_guard_altea_managed_sale()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  product public.inventory_master_entities%rowtype;
  departure public.inventory_dated_inventory%rowtype;
  booking public.altea_bookings%rowtype;
  service_local timestamp;
  service_at timestamptz;
  earlier_candidate timestamptz;
  service_zone text;
  departure_id uuid;
begin
  if new.status is distinct from 'CONFIRMED'
     or new.source_entity_id is null
     or new.payload->>'source' is distinct from 'INVENTORY_CONTROL_V9_12' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status not in ('REMOVED','CANCELLED','CANCELED')
       and new.booking_id is not distinct from old.booking_id
       and new.source_entity_id is not distinct from old.source_entity_id
       and new.payload->>'datedInventoryId' is not distinct from old.payload->>'datedInventoryId'
       and new.quantity is not distinct from old.quantity
       and new.currency is not distinct from old.currency
       and new.unit_amount is not distinct from old.unit_amount
       and new.total_amount is not distinct from old.total_amount then
      return new;
    end if;
  end if;

  -- The existing reservation RPC locks the booking, product and departure.
  -- Reading the same product under a shared lock waits for a concurrent
  -- stop-sale transaction and prevents a new allocation on a stale flag.
  select e.* into product from public.inventory_master_entities e
    where e.id = new.source_entity_id for share;
  if not found or product.operations->>'inventorySalesControlVersion' is distinct from 'ALTEA_V1' then
    return new;
  end if;
  if product.entity_type not in ('GUIDED_TOUR','ACTIVITY','PARTNER_TICKET','TRANSFER')
     or product.status is distinct from 'PUBLISHED'
     or product.active is not true or product.altea_visible is not true
     or product.customer_visible is not true
     or product.operations->'bookingAvailable' is distinct from 'true'::jsonb
     or product.operations->'requestOnly' = 'true'::jsonb then
    raise exception 'INVENTORY_SALES_STOPPED' using errcode = '23514';
  end if;

  departure_id := nullif(new.payload->>'datedInventoryId','')::uuid;
  select d.* into departure from public.inventory_dated_inventory d
    where d.id = departure_id and d.entity_id = product.id for share;
  if not found or departure.stop_sale is true or departure.blackout is true
     or departure.status not in ('OPEN','AVAILABLE','SOLD_OUT')
     or departure.service_date is null or departure.start_time is null or departure.booking_cutoff_hours is null
     or departure.start_time = time '24:00' or departure.booking_cutoff_hours < 0
     or departure.public_price is null or departure.public_price <= 0 or departure.public_price::text in ('NaN','Infinity','-Infinity')
     or departure.currency is null or departure.currency !~ '^[A-Z]{3}$'
     or departure.currency is distinct from product.commercial->>'currency'
     or new.currency is distinct from departure.currency
     or new.unit_amount is distinct from departure.public_price
     or new.quantity is null or new.quantity < 1 or new.quantity > 99
     or new.total_amount is distinct from departure.public_price * new.quantity
     or (coalesce(departure.adult_price,0) <> 0 and departure.adult_price <> departure.public_price)
     or (coalesce(departure.child_price,0) <> 0 and departure.child_price <> departure.public_price)
     or (coalesce(departure.infant_price,0) <> 0 and departure.infant_price <> departure.public_price) then
    raise exception 'INVENTORY_SALE_QUOTE_CHANGED' using errcode = '23514';
  end if;

  service_zone := coalesce(nullif(departure.payload #>> '{proposalOrigin,timezone}',''),nullif(product.details->>'timezone',''));
  if service_zone is null or not exists(select 1 from pg_catalog.pg_timezone_names where name = service_zone) then
    raise exception 'INVENTORY_SALE_TIMEZONE_REQUIRED' using errcode = '23514';
  end if;
  service_local := departure.service_date + departure.start_time;
  service_at := service_local at time zone service_zone;
  earlier_candidate := ((service_local - interval '1 day') at time zone service_zone) + interval '24 hours';
  if (earlier_candidate at time zone service_zone) = service_local and earlier_candidate < service_at then
    service_at := earlier_candidate;
  end if;
  if (service_at at time zone service_zone) is distinct from service_local
     or service_at <= clock_timestamp() + make_interval(hours => departure.booking_cutoff_hours) then
    raise exception 'INVENTORY_SALE_CUTOFF_REACHED' using errcode = '23514';
  end if;

  select b.* into booking from public.altea_bookings b where b.id = new.booking_id;
  if not found or upper(booking.status) in ('CANCELLED','CANCELED','VOID')
     or booking.currency is distinct from new.currency then
    raise exception 'INVENTORY_SALE_BOOKING_CHANGED' using errcode = '23514';
  end if;

  if product.entity_type = 'TRANSFER' then
    if (upper(coalesce(booking.product_type,'')) not in ('MIXED_PACKAGE','CHARTER_PACKAGE')
          and upper(coalesce(booking.booking_type,'')) not in ('DYNAMIC_PACKAGE','SKANDI_PACKAGE','GROUP_BOOKING'))
       or departure.price_basis is distinct from 'PER_PERSON_ONE_WAY'
       or product.details->>'direction' is distinct from 'INBOUND'
       or product.details->>'vehicleCapacity' is null
       or (product.details->>'vehicleCapacity')::numeric < coalesce(departure.held,0) + coalesce(departure.sold,0)
       or (select count(*) from public.altea_passengers p where p.booking_id = booking.id) <> new.quantity then
      raise exception 'INVENTORY_TRANSFER_PACKAGE_QUOTE_CHANGED' using errcode = '23514';
    end if;
  elsif departure.price_basis is distinct from 'PER_PERSON' then
    raise exception 'INVENTORY_SALE_PRICE_BASIS_CHANGED' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger inventory_guard_altea_managed_sale
  before insert or update on public.altea_booking_components
  for each row execute function public.inventory_guard_altea_managed_sale();

create function public.inventory_altea_sales_guard_ready()
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.altea_booking_components'::regclass
      and tgname = 'inventory_guard_altea_managed_sale' and tgenabled in ('O','A')
  )
  and to_regprocedure('public.inventory_commit_bundle(text,text,jsonb,jsonb,jsonb,uuid[],uuid,text,jsonb,uuid)') is not null;
$$;

revoke all on function public.inventory_guard_altea_managed_sale() from public, anon, authenticated;
revoke all on function public.inventory_altea_sales_guard_ready() from public, anon, authenticated;
grant execute on function public.inventory_guard_altea_managed_sale() to service_role;
grant execute on function public.inventory_altea_sales_guard_ready() to service_role;

commit;
