-- ALTEA Reservations: independent guard for the generic local component RPC.
-- Keep the existing managed ALTEA_V1 quote/cutoff trigger. Do not modify
-- existing bookings, supplier orders, allocations, or grants on existing RPCs.
begin;
create function public.inventory_guard_reservation_supplier_sale()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  product public.inventory_master_entities%rowtype;
  departure public.inventory_dated_inventory%rowtype;
  booking public.altea_bookings%rowtype;
  departure_id uuid;
begin
  if new.status is distinct from 'CONFIRMED'
     or new.source_entity_id is null
     or new.payload->>'source' is distinct from 'INVENTORY_CONTROL_V9_12' then
    return new;
  end if;
  -- Unchanged historical confirmations remain serviceable. A new/reactivated
  -- confirmation or changed allocation must pass today's rules.
  if tg_op = 'UPDATE' then
    if old.status = 'CONFIRMED'
       and new.booking_id is not distinct from old.booking_id
       and new.source_entity_id is not distinct from old.source_entity_id
       and new.supplier is not distinct from old.supplier
       and new.payload->>'source' is not distinct from old.payload->>'source'
       and new.payload->>'datedInventoryId' is not distinct from old.payload->>'datedInventoryId'
       and new.quantity is not distinct from old.quantity
       and new.currency is not distinct from old.currency
       and new.unit_amount is not distinct from old.unit_amount
       and new.total_amount is not distinct from old.total_amount then return new;
    end if;
  end if;
  select e.* into product from public.inventory_master_entities e
    where e.id = new.source_entity_id for share;
  if not found then raise exception 'INVENTORY_ENTITY_NOT_FOUND' using errcode='23514'; end if;
  if upper(coalesce(product.source,'')) = 'TIQETS'
     or product.details->>'distributionMode' = 'AFFILIATE_REDIRECT'
     or coalesce(product.code,'') ~ '^TIQ-[1-9][0-9]*$' then
    raise exception 'TIQETS_EXTERNAL_CHECKOUT_REQUIRED' using errcode='23514';
  end if;
  if product.entity_type in ('PACKAGE','ANCILLARY') then
    raise exception 'INVENTORY_COMPONENT_QUOTE_REQUIRED' using errcode='23514';
  end if;
  if product.entity_type not in ('GUIDED_TOUR','ACTIVITY','PARTNER_TICKET','TRANSFER') then return new; end if;
  if product.status is distinct from 'PUBLISHED' or product.active is not true
     or product.altea_visible is not true or product.operations->'bookingAvailable' is distinct from 'true'::jsonb
     or product.operations->'requestOnly' = 'true'::jsonb then
    raise exception 'INVENTORY_SALES_STOPPED' using errcode='23514';
  end if;
  departure_id := nullif(new.payload->>'datedInventoryId','')::uuid;
  select d.* into departure from public.inventory_dated_inventory d
    where d.id = departure_id and d.entity_id = product.id for share;
  if not found or departure.stop_sale is true or departure.blackout is true
     or departure.status not in ('OPEN','AVAILABLE','SOLD_OUT')
     or departure.service_date is null or departure.service_date < (clock_timestamp() at time zone 'UTC')::date
     or new.quantity is null or new.quantity < 1 or new.quantity > 99
     or new.unit_amount is null or new.unit_amount <= 0 or new.unit_amount::text in ('NaN','Infinity','-Infinity')
     or new.total_amount is distinct from new.unit_amount * new.quantity then
    raise exception 'INVENTORY_DEPARTURE_REQUIRED' using errcode='23514';
  end if;
  select b.* into booking from public.altea_bookings b where b.id = new.booking_id;
  if not found or upper(booking.status) in ('CANCELLED','CANCELED','VOID')
     or booking.currency is distinct from new.currency then
    raise exception 'INVENTORY_SALE_BOOKING_CHANGED' using errcode='23514';
  end if;
  return new;
end;
$$;
create trigger inventory_guard_reservation_supplier_sale
  before insert or update on public.altea_booking_components
  for each row execute function public.inventory_guard_reservation_supplier_sale();
revoke all on function public.inventory_guard_reservation_supplier_sale() from public, anon, authenticated;
grant execute on function public.inventory_guard_reservation_supplier_sale() to service_role;
commit;
