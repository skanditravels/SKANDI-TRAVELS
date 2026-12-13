-- Staged migration; approve and test before production deployment.
-- A referral is NOT a sale, ticket, local capacity allocation or receivable.
begin;
create table if not exists public.altea_external_experience_offers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.altea_bookings(id) on delete restrict,
  entity_id uuid not null references public.inventory_master_entities(id) on delete restrict,
  created_by_agent_user_id uuid not null references public.agent_users(id) on delete restrict,
  supplier text not null check (supplier='TIQETS'),
  supplier_product_id text not null check (supplier_product_id ~ '^[1-9][0-9]*$'),
  selection_key text not null unique check (selection_key ~ '^[a-f0-9]{64}$'),
  product_name text not null,
  variant_id text not null,
  variant_label text not null,
  service_date date not null,
  quantity integer not null check (quantity between 1 and 99),
  passenger_ids uuid[] not null check (cardinality(passenger_ids)=quantity),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  reference_price numeric check (reference_price>=0),
  affiliate_url text not null check (affiliate_url like 'https://www.tiqets.com/%'),
  checked_at timestamptz not null,
  customer_email text not null,
  language text not null check (language in ('EN','SV','NO','DA','FI')),
  delivery_status text not null default 'OFFER_CREATED' check (delivery_status in ('OFFER_CREATED','DISPATCHING','LINK_REQUESTED','DELIVERY_UNKNOWN')),
  supplier_status text not null default 'AWAITING_SUPPLIER' check (supplier_status in ('AWAITING_SUPPLIER')),
  dispatch_started_at timestamptz,
  trigger_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists altea_external_experience_booking_idx on public.altea_external_experience_offers(booking_id,created_at desc);
alter table public.altea_external_experience_offers enable row level security;
revoke all on public.altea_external_experience_offers from public,anon,authenticated;
grant select,insert,update on public.altea_external_experience_offers to service_role;
-- No browser API access, no generic supplier confirmation transition.
-- Keep history immutable. Use one invoker RPC to lock the booking, create a
-- deterministic offer and append the audit record in the same transaction.
create or replace function public.altea_create_external_experience_offer(p_offer jsonb)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  b public.altea_bookings%rowtype;
  e public.inventory_master_entities%rowtype;
  o public.altea_external_experience_offers%rowtype;
  ids uuid[];
begin
  select * into strict b from public.altea_bookings where id=(p_offer->>'booking_id')::uuid for update;
  if lower(b.status) in ('cancelled','canceled') or lower(trim(b.customer_email)) is distinct from p_offer->>'customer_email' then raise exception 'BOOKING_CHANGED'; end if;
  select * into strict e from public.inventory_master_entities where id=(p_offer->>'entity_id')::uuid for share;
  if e.entity_type<>'PARTNER_TICKET' or e.source<>'TIQETS' or e.source_reference is distinct from p_offer->>'supplier_product_id' or e.status<>'PUBLISHED' or e.active is distinct from true or e.customer_visible is distinct from true or e.altea_visible is distinct from true then raise exception 'EXPERIENCE_NOT_PUBLISHED'; end if;
  select array_agg(value::uuid order by value) into ids from jsonb_array_elements_text(p_offer->'passenger_ids');
  if cardinality(ids) is distinct from (p_offer->>'quantity')::integer or (select count(*) from public.altea_passengers where booking_id=b.id and id=any(ids)) is distinct from cardinality(ids)::bigint then raise exception 'PASSENGER_SELECTION_INVALID'; end if;
  if (p_offer->>'service_date')::date < (now() at time zone 'UTC')::date then raise exception 'SERVICE_DATE_INVALID'; end if;
  insert into public.altea_external_experience_offers(booking_id,entity_id,created_by_agent_user_id,supplier,supplier_product_id,selection_key,product_name,variant_id,variant_label,service_date,quantity,passenger_ids,currency,reference_price,affiliate_url,checked_at,customer_email,language)
  values(b.id,e.id,(p_offer->>'created_by_agent_user_id')::uuid,'TIQETS',e.source_reference,p_offer->>'selection_key',e.name,p_offer->>'variant_id',p_offer->>'variant_label',(p_offer->>'service_date')::date,cardinality(ids),ids,p_offer->>'currency',(p_offer->>'reference_price')::numeric,p_offer->>'affiliate_url',(p_offer->>'checked_at')::timestamptz,p_offer->>'customer_email',p_offer->>'language')
  on conflict(selection_key) do nothing returning * into o;
  if not found then
    select * into strict o from public.altea_external_experience_offers where selection_key=p_offer->>'selection_key' and booking_id=b.id;
  else
    insert into public.altea_pnr_history(booking_id,pnr_locator,event_type,payload,created_by_agent_user_id,supplier)
    values(b.id,b.pnr_locator,'EXTERNAL_EXPERIENCE_OFFER_CREATED',jsonb_build_object('offerId',o.id,'entityId',e.id,'serviceDate',o.service_date,'quantity',o.quantity),o.created_by_agent_user_id,'TIQETS');
  end if;
  return to_jsonb(o);
end $$;
revoke all on function public.altea_create_external_experience_offer(jsonb) from public,anon,authenticated;
grant execute on function public.altea_create_external_experience_offer(jsonb) to service_role;
-- Atomically claim dispatch after confirming the live booking contact and
-- publication flags; do not hold a DB transaction during the Wix API call.
create or replace function public.altea_claim_external_experience_email(p_booking_id uuid,p_offer_id uuid,p_email text,p_agent_id uuid,p_url text,p_price numeric,p_checked_at timestamptz)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $
declare b public.altea_bookings%rowtype; o public.altea_external_experience_offers%rowtype; e public.inventory_master_entities%rowtype;
begin
  select * into strict b from public.altea_bookings where id=p_booking_id for update;
  select * into strict o from public.altea_external_experience_offers where id=p_offer_id and booking_id=b.id for update;
  if o.delivery_status<>'OFFER_CREATED' then raise exception 'EXPERIENCE_DISPATCH_ALREADY_CLAIMED'; end if;
  if lower(b.status) in ('cancelled','canceled') or lower(trim(b.customer_email)) is distinct from p_email or o.customer_email is distinct from p_email or b.currency is distinct from o.currency then raise exception 'BOOKING_CHANGED'; end if;
  select * into strict e from public.inventory_master_entities where id=o.entity_id for share;
  if e.entity_type<>'PARTNER_TICKET' or e.source<>'TIQETS' or e.source_reference is distinct from o.supplier_product_id or e.status<>'PUBLISHED' or e.active is distinct from true or e.customer_visible is distinct from true or e.altea_visible is distinct from true then raise exception 'EXPERIENCE_NOT_PUBLISHED'; end if;
  if o.service_date < (now() at time zone 'UTC')::date or (b.departure_date is not null and o.service_date<b.departure_date) or (b.return_date is not null and o.service_date>b.return_date) or (select count(*) from public.altea_passengers where booking_id=b.id and id=any(o.passenger_ids)) is distinct from o.quantity::bigint then raise exception 'EXPERIENCE_SELECTION_CHANGED'; end if;
  update public.altea_external_experience_offers set delivery_status='DISPATCHING',dispatch_started_at=now(),affiliate_url=p_url,reference_price=p_price,checked_at=p_checked_at,updated_at=now() where id=o.id returning * into o;
  insert into public.altea_pnr_history(booking_id,pnr_locator,event_type,payload,created_by_agent_user_id,supplier)
    values(b.id,b.pnr_locator,'EXTERNAL_EXPERIENCE_DISPATCH_CLAIMED',jsonb_build_object('offerId',o.id),p_agent_id,'TIQETS');
  return to_jsonb(o);
end $;
revoke all on function public.altea_claim_external_experience_email(uuid,uuid,text,uuid,text,numeric,timestamptz) from public,anon,authenticated;
grant execute on function public.altea_claim_external_experience_email(uuid,uuid,text,uuid,text,numeric,timestamptz) to service_role;
commit;
