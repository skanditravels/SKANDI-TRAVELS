-- IC-07 staging candidate, NOT an applied migration.
-- Do not deploy/enable before isolated database tests, payment/ALTEA integration
-- and explicit production approval. Uses existing dated inventory counters.
begin;

create table public.inventory_customer_hold_enrollment (
  entity_id uuid primary key references public.inventory_master_entities(id) on delete restrict,
  enabled boolean not null default false
);
alter table public.inventory_customer_hold_enrollment enable row level security;
revoke all on public.inventory_customer_hold_enrollment from public, anon, authenticated;
grant select, insert, update on public.inventory_customer_hold_enrollment to service_role;

create table public.inventory_customer_holds (
  id uuid primary key,
  cart_id uuid not null references public.booking_carts(id) on delete restrict,
  entity_id uuid not null references public.inventory_master_entities(id) on delete restrict,
  departure_id uuid not null references public.inventory_dated_inventory(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 99),
  unit_amount numeric not null check (unit_amount > 0 and unit_amount::text not in ('NaN','Infinity','-Infinity')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  state text not null default 'HELD' check (state in ('HELD','RELEASED','EXPIRED')),
  cart_revision timestamptz not null,
  product_revision timestamptz not null,
  departure_revision timestamptz not null,
  external_offer_id text not null,
  external_stay_quote_id text,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  closed_at timestamptz,
  check (expires_at > created_at),
  check ((state = 'HELD') = (closed_at is null))
);
create unique index inventory_customer_one_live_hold
  on public.inventory_customer_holds(cart_id,entity_id) where state='HELD';
create index inventory_customer_hold_expiry
  on public.inventory_customer_holds(expires_at,id) where state='HELD';
alter table public.inventory_customer_holds enable row level security;
revoke all on public.inventory_customer_holds from public, anon, authenticated;
grant select, insert, update on public.inventory_customer_holds to service_role;

-- Service-role only; Wix must derive the member ID or hashed guest capability
-- from its existing authenticated booking context, never from customer input.
create function public.inventory_customer_hold_owner_v1(
  p_cart public.booking_carts, p_member text, p_guest_hash text
) returns boolean language sql stable security invoker set search_path='' as $$
  select case
    when p_guest_hash is not null then
      p_member is null and p_guest_hash ~ '^[a-f0-9]{64}$'
      and p_cart.member_id is null
      and p_cart.payload->>'guestAccessHash'=p_guest_hash
      and nullif(p_cart.payload->>'guestAccessExpiresAt','')::timestamptz > statement_timestamp()
    else p_member is not null and p_member<>'' and p_cart.member_id=p_member
  end is true;
$$;

create function public.inventory_customer_create_hold_v1(
  p_hold_id uuid, p_cart_id uuid, p_entity_id uuid, p_departure_id uuid,
  p_member text, p_guest_hash text, p_quantity integer, p_unit numeric, p_currency text,
  p_cart_revision timestamptz, p_product_revision timestamptz, p_departure_revision timestamptz,
  p_offer_id text, p_stay_quote_id text
) returns public.inventory_customer_holds
language plpgsql security invoker set search_path='' as $$
declare
  c public.booking_carts%rowtype;
  e public.inventory_master_entities%rowtype;
  d public.inventory_dated_inventory%rowtype;
  h public.inventory_customer_holds%rowtype;
  service_local timestamp;
  service_at timestamptz;
  earlier_candidate timestamptz;
  zone text;
  deadline timestamptz;
  expiry timestamptz;
begin
  if p_hold_id is null or p_quantity is null or p_quantity not between 1 and 99
     or p_unit is null or p_unit<=0 or p_unit::text in ('NaN','Infinity','-Infinity')
     or p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'CUSTOMER_HOLD_INVALID';
  end if;
  -- Cart -> product -> dated row matches the existing capacity lock boundary.
  select * into c from public.booking_carts where id=p_cart_id for update;
  if not found or not public.inventory_customer_hold_owner_v1(c,p_member,p_guest_hash) then
    raise exception 'CUSTOMER_HOLD_ACCESS_DENIED';
  end if;
  select * into h from public.inventory_customer_holds where id=p_hold_id;
  if found then
    if h.cart_id is distinct from c.id or h.entity_id is distinct from p_entity_id
       or h.departure_id is distinct from p_departure_id or h.quantity is distinct from p_quantity
       or h.unit_amount is distinct from p_unit or h.currency is distinct from p_currency
       or h.cart_revision is distinct from p_cart_revision or h.product_revision is distinct from p_product_revision
       or h.departure_revision is distinct from p_departure_revision
       or h.external_offer_id is distinct from p_offer_id or h.external_stay_quote_id is distinct from p_stay_quote_id then
      raise exception 'CUSTOMER_HOLD_IDEMPOTENCY_MISMATCH';
    end if;
    if h.state <> 'HELD' or h.expires_at<=clock_timestamp() then raise exception 'CUSTOMER_HOLD_NO_LONGER_ACTIVE'; end if;
    return h;
  end if;
  if c.status is null or c.status not in ('OfferAccepted','ExtrasSaved','TravelersPending','TravelersSaved')
     or c.updated_at is distinct from p_cart_revision
     or c.expires_at is null or c.expires_at<=clock_timestamp()
     or c.currency is distinct from p_currency
     or nullif(c.selected_offer_id,'') is null or c.selected_offer_id is distinct from p_offer_id
     or nullif(c.payload #>> '{stayQuote,id}','') is distinct from p_stay_quote_id
     or (c.payload->>'productType' in ('PACKAGE','MIXED_PACKAGE') and p_stay_quote_id is null) then
    raise exception 'CUSTOMER_HOLD_CART_CHANGED';
  end if;
  -- Enrollment is separate from the ordinary staff publication/release flags.
  -- There are intentionally no enrolled products in this candidate.
  perform 1 from public.inventory_customer_hold_enrollment
    where entity_id=p_entity_id and enabled is true for share;
  if not found then raise exception 'CUSTOMER_HOLD_NOT_ENROLLED'; end if;
  select * into e from public.inventory_master_entities where id=p_entity_id for share;
  if not found or e.updated_at is distinct from p_product_revision
     or e.entity_type not in ('GUIDED_TOUR','ACTIVITY') or e.source<>'SKANDI'
     or (e.entity_type='GUIDED_TOUR' and e.details->>'tourType' is distinct from 'SKANDI_GUIDED')
     or e.status<>'PUBLISHED' or not e.active or not e.customer_visible or not e.altea_visible
     or e.operations->>'inventorySalesControlVersion' is distinct from 'ALTEA_V1'
     or e.operations->'bookingAvailable' is distinct from 'true'::jsonb
     or e.operations->'requestOnly'='true'::jsonb or e.commercial->>'currency' is distinct from p_currency then
    raise exception 'CUSTOMER_HOLD_PRODUCT_CHANGED';
  end if;
  select * into d from public.inventory_dated_inventory where id=p_departure_id and entity_id=e.id for update;
  if not found or d.updated_at is distinct from p_departure_revision or d.stop_sale or d.blackout
     or d.status not in ('OPEN','AVAILABLE') or d.inventory_type is distinct from e.entity_type
     or d.price_basis<>'PER_PERSON' or d.currency is distinct from p_currency
     or d.public_price is distinct from p_unit
     or (d.adult_price<>0 and d.adult_price<>p_unit)
     or (d.child_price<>0 and d.child_price<>p_unit)
     or (d.infant_price<>0 and d.infant_price<>p_unit)
     or d.available<p_quantity or d.capacity_total-d.held-d.sold<p_quantity
     or d.held<0 or d.sold<0 or d.start_time is null or d.start_time=time '24:00'
     or d.booking_cutoff_hours<0 then
    raise exception 'CUSTOMER_HOLD_DEPARTURE_CHANGED';
  end if;
  zone:=coalesce(nullif(d.payload #>> '{proposalOrigin,timezone}',''),nullif(e.details->>'timezone',''));
  if zone is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=zone) then
    raise exception 'CUSTOMER_HOLD_TIMEZONE_REQUIRED';
  end if;
  service_local:=d.service_date+d.start_time;
  service_at:=service_local at time zone zone;
  earlier_candidate:=((service_local-interval '1 day') at time zone zone)+interval '24 hours';
  if (earlier_candidate at time zone zone)=service_local and earlier_candidate<service_at then service_at:=earlier_candidate; end if;
  deadline:=service_at-make_interval(hours=>d.booking_cutoff_hours);
  if (service_at at time zone zone) is distinct from service_local or deadline<=clock_timestamp() then
    raise exception 'CUSTOMER_HOLD_CUTOFF_REACHED';
  end if;
  expiry:=least(clock_timestamp()+interval '15 minutes',c.expires_at,deadline);
  -- Unique live cart/product index prevents a second hold under a new ID.
  insert into public.inventory_customer_holds(id,cart_id,entity_id,departure_id,quantity,unit_amount,currency,
    cart_revision,product_revision,departure_revision,external_offer_id,external_stay_quote_id,expires_at)
  values(p_hold_id,c.id,e.id,d.id,p_quantity,p_unit,p_currency,p_cart_revision,p_product_revision,
    p_departure_revision,p_offer_id,p_stay_quote_id,expiry) returning * into h;
  update public.inventory_dated_inventory set held=held+p_quantity where id=d.id;
  -- Existing inventory_smart_dated_defaults trigger derives available/status.
  return h;
end;
$$;

create function public.inventory_customer_close_hold_v1(
  p_hold_id uuid, p_cart_id uuid, p_member text, p_guest_hash text, p_action text
) returns public.inventory_customer_holds
language plpgsql security invoker set search_path='' as $$
declare
  c public.booking_carts%rowtype;
  h public.inventory_customer_holds%rowtype;
  d public.inventory_dated_inventory%rowtype;
begin
  if p_action is null or p_action not in ('RELEASE','EXPIRE') then raise exception 'CUSTOMER_HOLD_ACTION_INVALID'; end if;
  select * into c from public.booking_carts where id=p_cart_id for update;
  if not found or (p_action='RELEASE' and not public.inventory_customer_hold_owner_v1(c,p_member,p_guest_hash)) then
    raise exception 'CUSTOMER_HOLD_ACCESS_DENIED';
  end if;
  select * into h from public.inventory_customer_holds where id=p_hold_id and cart_id=c.id for update;
  if not found then raise exception 'CUSTOMER_HOLD_NOT_FOUND'; end if;
  if h.state<>'HELD' then return h; end if;
  -- Never reclaim capacity during external payment/order or reconciliation.
  if c.status is null or c.status not in ('Open','OfferAccepted','ExtrasSaved','TravelersPending','TravelersSaved','PaymentReady','Expired','Cancelled','Canceled') then
    raise exception 'CUSTOMER_HOLD_RECONCILIATION_REQUIRED';
  end if;
  if p_action='EXPIRE' and h.expires_at>clock_timestamp() then raise exception 'CUSTOMER_HOLD_NOT_EXPIRED'; end if;
  select * into d from public.inventory_dated_inventory where id=h.departure_id and entity_id=h.entity_id for update;
  if not found or d.held<h.quantity then raise exception 'CUSTOMER_HOLD_CAPACITY_MISMATCH'; end if;
  update public.inventory_dated_inventory set held=held-h.quantity where id=d.id;
  update public.inventory_customer_holds set state=case when p_action='EXPIRE' then 'EXPIRED' else 'RELEASED' end,
    closed_at=clock_timestamp() where id=h.id returning * into h;
  return h;
end;
$$;

-- This staged increment is not a payment integration. Prevent any held cart
-- from entering payment until atomic held-to-sold and ALTEA handoff exist.
create function public.inventory_customer_hold_payment_guard_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.status in ('PaymentPending','Committing','Confirmed','ReconciliationRequired')
     and exists(select 1 from public.inventory_customer_holds where cart_id=new.id and state='HELD') then
    raise exception 'CUSTOMER_HOLD_PAYMENT_INTEGRATION_REQUIRED';
  end if;
  return new;
end;
$$;
create trigger inventory_customer_hold_payment_guard_v1
  before update of status on public.booking_carts
  for each row execute function public.inventory_customer_hold_payment_guard_v1();

revoke all on function public.inventory_customer_hold_owner_v1(public.booking_carts,text,text) from public, anon, authenticated;
revoke all on function public.inventory_customer_create_hold_v1(uuid,uuid,uuid,uuid,text,text,integer,numeric,text,timestamptz,timestamptz,timestamptz,text,text) from public, anon, authenticated;
revoke all on function public.inventory_customer_close_hold_v1(uuid,uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.inventory_customer_hold_payment_guard_v1() from public, anon, authenticated;
grant execute on function public.inventory_customer_hold_owner_v1(public.booking_carts,text,text) to service_role;
grant execute on function public.inventory_customer_create_hold_v1(uuid,uuid,uuid,uuid,text,text,integer,numeric,text,timestamptz,timestamptz,timestamptz,text,text) to service_role;
grant execute on function public.inventory_customer_close_hold_v1(uuid,uuid,text,text,text) to service_role;
grant execute on function public.inventory_customer_hold_payment_guard_v1() to service_role;

commit;
