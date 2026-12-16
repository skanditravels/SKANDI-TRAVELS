-- OPS-03 staged deployment. No production changes until approved.
-- Whole-component allocation: selected passengers consume exactly the purchased
-- quantity. Canonical dated inventory is the route reference. No ticket/payment writes.
begin;
create table public.ops_transfer_allocations (
 component_id uuid primary key references public.altea_booking_components(id) on delete restrict,
 service_id uuid not null references public.vehicle_assignments(id) on delete restrict,
 dated_inventory_id uuid not null references public.inventory_dated_inventory(id) on delete restrict,
 booking_id uuid not null references public.altea_bookings(id) on delete restrict,
 passenger_ids uuid[] not null check(cardinality(passenger_ids)>0),
 quantity integer not null check(quantity=cardinality(passenger_ids)),
 allocated_by text not null,
 allocated_at timestamptz not null default clock_timestamp()
);
create index ops_transfer_allocations_service on public.ops_transfer_allocations(service_id);
create index ops_transfer_allocations_booking on public.ops_transfer_allocations(booking_id);
alter table public.ops_transfer_allocations enable row level security;
revoke all on public.ops_transfer_allocations from public,anon,authenticated;
grant select,insert,delete on public.ops_transfer_allocations to service_role;

-- Lock order matches existing service editor (vehicle before service).
-- Serialize manifest changes and reject stale source revisions. Existing manual
-- loads are never silently added to or replaced; start with a zero-count draft.
create function public.ops_transport_allocate_transfer(p_data jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
 sid uuid:=(p_data->>'serviceId')::uuid;
 cid uuid:=(p_data->>'componentId')::uuid;
 actor text:=trim(coalesce(p_data->>'actor',''));
 s public.vehicle_assignments%rowtype;
 v public.ops_transport_vehicles%rowtype;
 c public.altea_booking_components%rowtype;
 b public.altea_bookings%rowtype;
 d public.inventory_dated_inventory%rowtype;
 a public.ops_transfer_allocations%rowtype;
 ids uuid[];
 current_count integer;
 new_count integer;
 zone text;
 entity_zone text;
 release_only boolean:=coalesce((p_data->>'release')::boolean,false);
begin
 if actor='' then raise exception 'OPS_TRANSPORT_ACTOR_REQUIRED'; end if;
 perform pg_advisory_xact_lock(hashtextextended('ops-transfer-allocation',0));
 select * into s from public.vehicle_assignments where id=sid;
 if not found or s.payload->>'operatorType' is distinct from 'OWN' then raise exception 'OPS_TRANSPORT_ALLOCATION_OWN_ONLY'; end if;
 select * into strict v from public.ops_transport_vehicles where id=nullif(s.payload->>'vehicleId','')::uuid for update;
 select * into strict s from public.vehicle_assignments where id=sid for update;
 if s.payload->>'kind' is distinct from 'BUS' or s.payload->>'opsTransportVersion' is distinct from '2' or
    s.payload->>'operatorType' is distinct from 'OWN' or s.payload->>'vehicleId' is distinct from v.id::text or
    (s.status in ('DRAFT','SCHEDULED','CONFIRMED') and s.start_time<s.end_time and s.end_time>now()) is not true or
    s.updated_at is null or s.updated_at is distinct from nullif(p_data->>'expectedUpdatedAt','')::timestamptz then
   raise exception 'OPS_TRANSPORT_ASSIGNMENT_CHANGED';
 end if;
 select * into strict c from public.altea_booking_components where id=cid for update;
 select * into strict b from public.altea_bookings where id=c.booking_id for update;
 select * into a from public.ops_transfer_allocations where component_id=cid;
 select coalesce(sum(quantity),0)::integer into current_count from public.ops_transfer_allocations where service_id=sid;
 if coalesce((s.payload->>'passengerCount')::integer,-1)<>current_count then raise exception 'OPS_TRANSPORT_ALLOCATION_MANUAL_LOAD'; end if;
 if release_only then
   if a.component_id is null or a.service_id<>sid then raise exception 'OPS_TRANSPORT_ALLOCATION_NOT_FOUND'; end if;
   perform 1 from public.altea_passengers where id=any(a.passenger_ids) order by id for update;
   -- Never remove an operational manifest that has already been used.
   if exists(select 1 from public.altea_passengers p where p.id=any(a.passenger_ids) and coalesce(p.payload->'transferDcs'->cid::text,'{}'::jsonb)<>'{}'::jsonb)
      or coalesce(c.payload->'transferDcsState','{}'::jsonb)<>'{}'::jsonb then raise exception 'OPS_TRANSPORT_ALLOCATION_DCS_ACTIVE'; end if;
   delete from public.ops_transfer_allocations where component_id=cid;
   new_count:=current_count-a.quantity;
 else
   if a.component_id is not null and a.service_id<>sid then raise exception 'OPS_TRANSPORT_ALLOCATION_EXISTS'; end if;
   if jsonb_typeof(p_data->'passengerIds') is distinct from 'array' then raise exception 'OPS_TRANSPORT_ALLOCATION_PASSENGERS_INVALID'; end if;
   select array_agg(value::uuid order by value::uuid) into ids from jsonb_array_elements_text(p_data->'passengerIds');
   if cardinality(ids) is distinct from c.quantity or (select count(distinct x) from unnest(ids) x)<>c.quantity then
     raise exception 'OPS_TRANSPORT_ALLOCATION_PASSENGERS_INVALID';
   end if;
   -- A retry must name the same travelers. Keep the stored manifest intact on mismatch.
   if a.component_id is not null then
     if ids is distinct from a.passenger_ids then raise exception 'OPS_TRANSPORT_ALLOCATION_UNVERIFIED'; end if;
     return jsonb_build_object('alreadyAllocated',true,'componentId',cid,'serviceId',sid);
   end if;
   if c.component_type is distinct from 'TRANSFER' or c.supplier is distinct from 'SKANDI' or c.status is distinct from 'CONFIRMED' or c.payload->>'source' is distinct from 'INVENTORY_CONTROL_V9_12' or lower(b.status) in ('cancelled','canceled','void') or c.quantity is null or c.quantity<1 then raise exception 'OPS_TRANSPORT_ALLOCATION_SOURCE_INVALID'; end if;
   select * into strict d from public.inventory_dated_inventory where id=nullif(c.payload->>'datedInventoryId','')::uuid and entity_id=c.source_entity_id for share;
   -- The route reference is an explicit selection, never a name match.
   zone:=nullif(s.payload->>'timeZone','');
   select nullif(details->>'timezone','') into entity_zone from public.inventory_master_entities where id=d.entity_id and entity_type='TRANSFER' for share;
   if entity_zone is null or zone is distinct from entity_zone then raise exception 'OPS_TRANSPORT_ALLOCATION_ROUTE_MISMATCH'; end if;
   if zone is null or s.route_id is distinct from d.id::text or d.service_date is distinct from (s.start_time at time zone zone)::date or d.start_time is null or d.service_date+d.start_time not between (s.start_time at time zone zone) and (s.end_time at time zone zone) then raise exception 'OPS_TRANSPORT_ALLOCATION_ROUTE_MISMATCH'; end if;
   if s.booking_reference is not null and s.booking_reference is distinct from b.booking_reference and s.booking_reference is distinct from b.pnr_locator then raise exception 'OPS_TRANSPORT_ALLOCATION_ROUTE_MISMATCH'; end if;
   if v.status is distinct from 'AVAILABLE' or v.inspection_due is null or v.insurance_due is null or v.inspection_due<(s.end_time at time zone zone)::date or v.insurance_due<(s.end_time at time zone zone)::date then raise exception 'OPS_TRANSPORT_VEHICLE_UNAVAILABLE'; end if;
   perform 1 from public.altea_passengers where id=any(ids) and booking_id=b.id order by id for update;
   if (select count(*) from public.altea_passengers where id=any(ids) and booking_id=b.id)<>c.quantity then raise exception 'OPS_TRANSPORT_ALLOCATION_PASSENGERS_INVALID'; end if;
   if exists(select 1 from public.altea_passengers p where p.id=any(ids) and coalesce(p.payload->'transferDcs'->cid::text,'{}'::jsonb)<>'{}'::jsonb) or coalesce(c.payload->'transferDcsState','{}'::jsonb)<>'{}'::jsonb then raise exception 'OPS_TRANSPORT_ALLOCATION_DCS_ACTIVE'; end if;
   if exists(select 1 from public.ops_transfer_allocations x join public.vehicle_assignments z on z.id=x.service_id where x.passenger_ids&&ids and (x.dated_inventory_id=d.id or (z.start_time<s.end_time and z.end_time>s.start_time))) then raise exception 'OPS_TRANSPORT_ALLOCATION_PASSENGER_CONFLICT'; end if;
   new_count:=current_count+c.quantity;
   if new_count>v.seat_capacity then raise exception 'OPS_TRANSPORT_CAPACITY_EXCEEDED'; end if;
   insert into public.ops_transfer_allocations(component_id,service_id,dated_inventory_id,booking_id,passenger_ids,quantity,allocated_by) values(cid,sid,d.id,b.id,ids,c.quantity,actor);
 end if;
 update public.vehicle_assignments set payload=payload||jsonb_build_object('passengerCount',new_count),updated_at=clock_timestamp() where id=sid;
 insert into public.ops_transport_events(vehicle_id,assignment_id,action,actor_staff_id,after_state) values(v.id,sid,case when release_only then 'TRANSFER_ALLOCATION_RELEASED' else 'TRANSFER_ALLOCATED' end,actor,jsonb_build_object('componentId',cid,'quantity',case when release_only then a.quantity else c.quantity end,'allocatedCount',new_count));
 return jsonb_build_object('componentId',cid,'serviceId',sid,'allocatedCount',new_count,'released',release_only);
end $$;
revoke all on function public.ops_transport_allocate_transfer(jsonb) from public,anon,authenticated;
grant execute on function public.ops_transport_allocate_transfer(jsonb) to service_role;

-- Prevent legacy service editor, inventory edits, or booking servicing from
-- silently invalidating a manifest. Release/replan first; completed services
-- retain their historical manifest. No deletion of active allocations.
create function public.ops_guard_allocated_service() returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare n integer;
begin
 select coalesce(sum(quantity),0)::integer into n from public.ops_transfer_allocations where service_id=old.id;
 if n=0 then if tg_op='DELETE' then return old; end if; return new; end if;
 if tg_op='DELETE' then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
 if new.updated_at is null or (new.status in ('DRAFT','SCHEDULED','CONFIRMED','COMPLETED')) is not true
    or new.route_id is distinct from old.route_id
    or new.start_time is distinct from old.start_time
    or new.end_time is distinct from old.end_time
    or new.booking_reference is distinct from old.booking_reference
    or new.payload->>'vehicleId' is distinct from old.payload->>'vehicleId'
    or new.payload->>'operatorType' is distinct from old.payload->>'operatorType'
    or new.payload->>'timeZone' is distinct from old.payload->>'timeZone'
    or (old.status in ('SCHEDULED','CONFIRMED','COMPLETED') and new.status='DRAFT')
    or (old.status='COMPLETED' and new.status<>'COMPLETED')
    or coalesce((new.payload->>'passengerCount')::integer,-1)<>n
    or coalesce((new.payload->>'seatCapacity')::integer,0)<n then
   raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST';
 end if;
 return new;
end $$;
create trigger ops_guard_allocated_service before update or delete on public.vehicle_assignments for each row execute function public.ops_guard_allocated_service();
create function public.ops_guard_allocated_component() returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if not exists(select 1 from public.ops_transfer_allocations where component_id=old.id) then if tg_op='DELETE' then return old; end if; return new; end if;
 if tg_op='DELETE' then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
 if new.payload->'transferDcsState' is distinct from old.payload->'transferDcsState' then raise exception 'OPS_TRANSPORT_DCS_CHECKOFF_ONLY'; end if;
 if new.status is distinct from old.status or new.quantity is distinct from old.quantity or new.booking_id is distinct from old.booking_id or new.component_type is distinct from old.component_type or new.supplier is distinct from old.supplier or new.source_entity_id is distinct from old.source_entity_id or new.payload->>'datedInventoryId' is distinct from old.payload->>'datedInventoryId' or new.payload->>'source' is distinct from old.payload->>'source' then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
 return new;
end $$;
create trigger ops_guard_allocated_component before update or delete on public.altea_booking_components for each row execute function public.ops_guard_allocated_component();
create function public.ops_guard_allocated_passenger() returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if exists(select 1 from public.ops_transfer_allocations where old.id=any(passenger_ids)) then
   if tg_op='DELETE' then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
   if new.booking_id is distinct from old.booking_id then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger ops_guard_allocated_passenger before update or delete on public.altea_passengers for each row execute function public.ops_guard_allocated_passenger();
create function public.ops_guard_allocated_departure() returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if exists(select 1 from public.ops_transfer_allocations where dated_inventory_id=old.id) then
   if tg_op='DELETE' then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
   if new.entity_id is distinct from old.entity_id or new.service_date is distinct from old.service_date or new.start_time is distinct from old.start_time or new.end_time is distinct from old.end_time then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger ops_guard_allocated_departure before update or delete on public.inventory_dated_inventory for each row execute function public.ops_guard_allocated_departure();
create function public.ops_guard_allocated_booking() returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if lower(new.status) in ('cancelled','canceled','void') and new.status is distinct from old.status and exists(select 1 from public.ops_transfer_allocations where booking_id=old.id) then raise exception 'OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST'; end if;
 return new;
end $$;
create trigger ops_guard_allocated_booking before update on public.altea_bookings for each row execute function public.ops_guard_allocated_booking();
revoke all on function public.ops_guard_allocated_service(),public.ops_guard_allocated_component(),public.ops_guard_allocated_passenger(),public.ops_guard_allocated_departure(),public.ops_guard_allocated_booking() from public,anon,authenticated;
-- Check-off and luggage recording for a single allocated traveler. No coach
-- seat assignment or per-booking dispatch: those require a whole-coach DCS.
create function public.ops_transfer_checkoff(p_data jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
 cid uuid:=(p_data->>'componentId')::uuid;
 pid uuid:=(p_data->>'passengerId')::uuid;
 bid uuid:=(p_data->>'bookingId')::uuid;
 a public.ops_transfer_allocations%rowtype;
 s public.vehicle_assignments%rowtype;
 p public.altea_passengers%rowtype;
 c public.altea_booking_components%rowtype;
 changes jsonb:=p_data->'patch';
 v public.ops_transport_vehicles%rowtype;
 current_state jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('ops-transfer-allocation',0));
 select * into a from public.ops_transfer_allocations where component_id=cid and booking_id=bid and pid=any(passenger_ids);
 if not found then raise exception 'OPS_TRANSPORT_ALLOCATION_NOT_FOUND'; end if;
 select * into strict s from public.vehicle_assignments where id=a.service_id;
 select * into strict v from public.ops_transport_vehicles where id=nullif(s.payload->>'vehicleId','')::uuid for share;
 select * into strict s from public.vehicle_assignments where id=a.service_id for share;
 if s.payload->>'vehicleId' is distinct from v.id::text then raise exception 'OPS_TRANSPORT_ASSIGNMENT_CHANGED'; end if;
 select * into strict c from public.altea_booking_components where id=cid for share;
 if nullif(p_data->>'agentId','') is null or
    (s.status in ('SCHEDULED','CONFIRMED') and s.start_time<s.end_time and s.end_time>now()
     and c.status='CONFIRMED' and v.status='AVAILABLE'
     and v.inspection_due>=(s.end_time at time zone (s.payload->>'timeZone'))::date
     and v.insurance_due>=(s.end_time at time zone (s.payload->>'timeZone'))::date) is not true then
   raise exception 'OPS_TRANSPORT_ALLOCATION_NOT_PUBLISHED';
 end if;
 select * into strict p from public.altea_passengers where id=pid and booking_id=bid for update;
 if jsonb_typeof(changes) is distinct from 'object' or changes='{}'::jsonb or exists(select 1 from jsonb_object_keys(changes) k where k not in ('acceptance','bags','weight','remarks','voucherVerified')) then raise exception 'OPS_TRANSPORT_DCS_CHECKOFF_ONLY'; end if;
 if changes ? 'acceptance' and coalesce(changes->>'acceptance','') not in ('BOOKED','ACCEPTED','NO_SHOW') then raise exception 'OPS_TRANSPORT_DCS_CHECKOFF_ONLY'; end if;
 if changes ? 'bags' and (jsonb_typeof(changes->'bags')<>'number' or (changes->>'bags')::numeric<0 or (changes->>'bags')::numeric>100 or trunc((changes->>'bags')::numeric)<>(changes->>'bags')::numeric) then raise exception 'OPS_TRANSPORT_DCS_CHECKOFF_ONLY'; end if;
 if changes ? 'weight' and (jsonb_typeof(changes->'weight')<>'number' or (changes->>'weight')::numeric<0 or (changes->>'weight')::numeric>1000) then raise exception 'OPS_TRANSPORT_DCS_CHECKOFF_ONLY'; end if;
 if changes ? 'remarks' and (jsonb_typeof(changes->'remarks')<>'string' or length(changes->>'remarks')>500) then raise exception 'OPS_TRANSPORT_DCS_CHECKOFF_ONLY'; end if;
 if changes ? 'voucherVerified' and jsonb_typeof(changes->'voucherVerified')<>'boolean' then raise exception 'OPS_TRANSPORT_DCS_CHECKOFF_ONLY'; end if;
 current_state:=coalesce(p.payload->'transferDcs'->cid::text,'{}'::jsonb);
 if current_state->>'boarding'='BOARDED' then raise exception 'OPS_TRANSPORT_ALLOCATION_DCS_ACTIVE'; end if;
 update public.altea_passengers set payload=coalesce(payload,'{}'::jsonb)||jsonb_build_object('transferDcs',coalesce(payload->'transferDcs','{}'::jsonb)||jsonb_build_object(cid::text,current_state||changes||jsonb_build_object('updatedAt',clock_timestamp()))),updated_at=clock_timestamp() where id=pid;
 insert into public.altea_pnr_history(booking_id,pnr_locator,event_type,payload,supplier,created_by_agent_user_id)
 select bid,b.pnr_locator,'OPS_TRANSFER_CHECKOFF',jsonb_build_object('componentId',cid,'serviceId',s.id,'passengerId',pid,'patch',changes),'SKANDI',nullif(p_data->>'agentId','')::uuid from public.altea_bookings b where b.id=bid;
 return jsonb_build_object('ok',true,'passengerId',pid,'componentId',cid);
end $$;
revoke all on function public.ops_transfer_checkoff(jsonb) from public,anon,authenticated;
grant execute on function public.ops_transfer_checkoff(jsonb) to service_role;
commit;
