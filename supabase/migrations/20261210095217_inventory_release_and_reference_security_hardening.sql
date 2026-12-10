-- Preserve existing contracts; narrow the public projection and make release fail closed.
alter function public.skandi_reference_json_text(jsonb,boolean) set search_path = '';
alter function public.skandi_reference_json_text_array(jsonb) set search_path = '';
alter function public.skandi_reference_safe_timestamptz(jsonb) set search_path = '';
alter function public.skandi_reference_safe_numeric(jsonb) set search_path = '';
alter function public.normalize_skandi_agent_id(text) set search_path = '';
alter function public.sync_agent_users_canonical_id() set search_path = '';
alter function public.sync_org_assignment_agent_ids() set search_path = '';
alter function public.sync_org_assignment_audit_agent_ids() set search_path = '';
alter function public.sync_payroll_agent_identity() set search_path = '';

create or replace function public.get_aircraft_display_airlines_public()
returns table(airline_id text, airline_name text, short_name text, iata_code text, icao_code text, website text, summary text, hero_aircraft_url text, aircraft_families_text text, aircraft_configurations_json text, aircraft_config_source_urls_json text, aircraft_config_review_notes text, aircraft_config_last_reviewed text, active boolean, staff_visible boolean, status text, slug text)
language sql stable security definer set search_path = ''
as $$
  select "ID"::text,"Title"::text,"shortName"::text,"iataCode"::text,"icaoCode"::text,
    website::text,summary::text,"heroAircraftUrl"::text,"aircraftFamiliesText"::text,
    "aircraftConfigurationsJson"::text,"aircraftConfigSourceUrlsJson"::text,
    null::text,"aircraftConfigLastReviewed"::text,active,staff_visible,status::text,slug::text
  from public.travel_info_airlines
  where active is true and customer_visible is true and status='PUBLISHED'
  order by "Title" asc;
$$;

create or replace function public.inventory_altea_release_component_v9(
  p_component_id uuid, p_agent_user_id uuid default null
) returns public.altea_booking_components
language plpgsql security invoker set search_path = ''
as $$
declare
  v_component public.altea_booking_components%rowtype;
  v_booking_id uuid;
  v_dated_id uuid;
  v_dated public.inventory_dated_inventory%rowtype;
  v_raw text;
begin
  select booking_id into v_booking_id from public.altea_booking_components where id=p_component_id;
  if not found then raise exception 'BOOKING_COMPONENT_NOT_FOUND'; end if;
  -- Match the add RPC's booking-first lock order; recheck after locking.
  perform 1 from public.altea_bookings where id=v_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  select * into v_component from public.altea_booking_components where id=p_component_id for update;
  if not found or v_component.booking_id is distinct from v_booking_id then
    raise exception 'BOOKING_COMPONENT_CHANGED';
  end if;
  if upper(v_component.supplier) is distinct from 'SKANDI' then
    raise exception 'SUPPLIER_COMPONENT_MUST_BE_SERVICED_EXTERNALLY';
  end if;
  if upper(v_component.status)='REMOVED' then return v_component; end if;
  v_raw:=nullif(v_component.payload->>'datedInventoryId','');
  if upper(v_component.status) in ('CANCELLED','CANCELED') then
    if v_raw is not null then raise exception 'INVENTORY_CANCELLED_REQUIRES_RECONCILIATION'; end if;
    return v_component;
  end if;
  if v_raw is not null then
    if v_component.payload->>'source' is distinct from 'INVENTORY_CONTROL_V9_12'
       or v_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or v_component.source_entity_id is null or v_component.quantity<1 then
      raise exception 'INVENTORY_RESERVATION_OWNERSHIP_INVALID';
    end if;
    v_dated_id:=v_raw::uuid;
    select * into v_dated from public.inventory_dated_inventory
      where id=v_dated_id and entity_id=v_component.source_entity_id for update;
    if not found or v_dated.sold<v_component.quantity then
      raise exception 'INVENTORY_RESERVATION_CAPACITY_MISMATCH';
    end if;
    update public.inventory_dated_inventory
      set sold=sold-v_component.quantity,
          updated_by_agent_user_id=coalesce(p_agent_user_id,updated_by_agent_user_id),
          updated_at=now()
      where id=v_dated_id;
    -- The existing smart dated defaults trigger derives available and status.
  end if;
  update public.altea_booking_components set status='REMOVED',updated_at=now()
    where id=p_component_id returning * into v_component;
  insert into public.altea_pnr_history(booking_id,pnr_locator,event_type,payload,created_by_agent_user_id,supplier)
    select b.id,b.pnr_locator,'INVENTORY_COMPONENT_RELEASED',
      jsonb_build_object('componentId',v_component.id,'datedInventoryId',v_dated_id,'quantity',v_component.quantity),
      p_agent_user_id,'SKANDI'
    from public.altea_bookings b where b.id=v_booking_id;
  return v_component;
end;
$$;
revoke all on function public.inventory_altea_release_component_v9(uuid,uuid) from public,anon,authenticated;
grant execute on function public.inventory_altea_release_component_v9(uuid,uuid) to service_role;

create index if not exists idx_altea_booking_components_created_by_agent on public.altea_booking_components(created_by_agent_user_id);
create index if not exists idx_altea_booking_documents_passenger on public.altea_booking_documents(passenger_id);
create index if not exists idx_inventory_catalog_entries_created_by_agent on public.inventory_catalog_entries(created_by_agent_user_id);
create index if not exists idx_inventory_catalog_entries_updated_by_agent on public.inventory_catalog_entries(updated_by_agent_user_id);
