\set ON_ERROR_STOP on
-- Isolated PostgreSQL acceptance fixture only; never run against production.
-- Match the verified Supabase service_role; anon/authenticated do not bypass RLS.
create role service_role nologin bypassrls;
create role anon nologin;
create role authenticated nologin;
create table public.altea_bookings(id uuid primary key,booking_reference text,pnr_locator text,status text);
create table public.altea_booking_components(id uuid primary key,booking_id uuid references public.altea_bookings,component_type text,supplier text,source_entity_id uuid,status text,quantity integer,payload jsonb);
create table public.altea_passengers(id uuid primary key,booking_id uuid references public.altea_bookings,payload jsonb,updated_at timestamptz default now());
create table public.inventory_master_entities(id uuid primary key,entity_type text,details jsonb);
create table public.inventory_dated_inventory(id uuid primary key,entity_id uuid,service_date date,start_time time,end_time time);
create table public.vehicle_assignments(id uuid primary key,route_id text,booking_reference text,start_time timestamptz,end_time timestamptz,status text,payload jsonb,updated_at timestamptz default now());
create table public.ops_transport_vehicles(id uuid primary key,status text,seat_capacity integer,inspection_due date,insurance_due date);
create table public.ops_transport_events(id bigint generated always as identity,vehicle_id uuid,assignment_id uuid,action text,actor_staff_id text,after_state jsonb);
create table public.altea_pnr_history(id bigint generated always as identity,booking_id uuid,pnr_locator text,event_type text,payload jsonb,supplier text,created_by_agent_user_id uuid);
grant usage on schema public to service_role;
grant select,insert,update,delete on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
\ir ../../supabase/staging/ops_transfer_allocations.sql

-- Test-only helper IDs and assertion functions, fixture values never deployed.
create function public.test_id(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function public.test_require(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'ASSERTION: %',message; end if; end $$;
create function public.test_reject(stmt text, expected text) returns void language plpgsql as $$
begin
 begin execute stmt; exception when others then if sqlerrm like '%'||expected||'%' then return; end if; raise; end;
 raise exception 'ASSERTION: expected error %',expected;
end $$;
set timezone='UTC';
insert into public.altea_bookings values(test_id(1),'SK1','SK1','confirmed'),(test_id(2),'SK2','SK2','confirmed'),(test_id(3),'SK3','SK3','confirmed');
insert into public.inventory_master_entities values(test_id(10),'TRANSFER','{"timezone":"UTC"}');
insert into public.inventory_dated_inventory values(test_id(11),test_id(10),current_date+10,'10:00','11:00');
insert into public.ops_transport_vehicles values(test_id(20),'AVAILABLE',3,current_date+100,current_date+100);
insert into public.vehicle_assignments(id,route_id,start_time,end_time,status,payload) values
(test_id(30),test_id(11)::text,(current_date+10)+'09:30'::time,(current_date+10)+'11:30'::time,'DRAFT',jsonb_build_object('kind','BUS','opsTransportVersion',2,'operatorType','OWN','vehicleId',test_id(20),'timeZone','UTC','passengerCount',0,'seatCapacity',3)),
(test_id(31),'wrong-route',(current_date+10)+'09:30'::time,(current_date+10)+'11:30'::time,'DRAFT',jsonb_build_object('kind','BUS','opsTransportVersion',2,'operatorType','OWN','vehicleId',test_id(20),'timeZone','UTC','passengerCount',0,'seatCapacity',3)),
(test_id(32),test_id(11)::text,(current_date+10)+'09:30'::time,(current_date+10)+'11:30'::time,'DRAFT',jsonb_build_object('kind','BUS','opsTransportVersion',2,'operatorType','OWN','vehicleId',test_id(20),'timeZone','UTC','passengerCount',1,'seatCapacity',3));
insert into public.altea_booking_components values
(test_id(40),test_id(1),'TRANSFER','SKANDI',test_id(10),'CONFIRMED',2,jsonb_build_object('source','INVENTORY_CONTROL_V9_12','datedInventoryId',test_id(11))),
(test_id(41),test_id(2),'TRANSFER','SKANDI',test_id(10),'CONFIRMED',2,jsonb_build_object('source','INVENTORY_CONTROL_V9_12','datedInventoryId',test_id(11))),
(test_id(42),test_id(1),'TRANSFER','SKANDI',test_id(10),'CONFIRMED',1,jsonb_build_object('source','INVENTORY_CONTROL_V9_12','datedInventoryId',test_id(11))),
(test_id(43),test_id(3),'TRANSFER','SKANDI',test_id(10),'CONFIRMED',1,jsonb_build_object('source','INVENTORY_CONTROL_V9_12','datedInventoryId',test_id(11)));
insert into public.altea_passengers(id,booking_id,payload) values(test_id(50),test_id(1),'{}'),(test_id(51),test_id(1),'{}'),(test_id(52),test_id(1),'{}'),(test_id(53),test_id(2),'{}'),(test_id(54),test_id(2),'{}'),(test_id(55),test_id(3),'{}');
create function public.test_allocate(sid integer,cid integer,pids integer[],release boolean default false) returns jsonb language sql as $$
 select public.ops_transport_allocate_transfer(jsonb_build_object('serviceId',test_id(sid),'componentId',test_id(cid),'actor','TEST-OPS','expectedUpdatedAt',(select updated_at from public.vehicle_assignments where id=test_id(sid)),'passengerIds',coalesce((select jsonb_agg(test_id(x)) from unnest(pids) x),'[]'::jsonb),'release',release))
$$;
create function public.test_checkoff(cid integer,bid integer,pid integer,changes jsonb) returns jsonb language sql as $$
 select public.ops_transfer_checkoff(jsonb_build_object('componentId',test_id(cid),'bookingId',test_id(bid),'passengerId',test_id(pid),'agentId',test_id(99),'patch',changes))
$$;
select test_require(not has_table_privilege('anon','public.ops_transfer_allocations','SELECT'),'anon read denied');
select test_require(not has_function_privilege('authenticated','public.ops_transport_allocate_transfer(jsonb)','EXECUTE'),'authenticated execution denied');
set role service_role;
-- The shared assignment table allows partial rows. An absent status, window or
-- revision must not qualify as an active service, even when the other inputs match.
begin;
savepoint complete_assignment;
update public.vehicle_assignments set status=null where id=test_id(30);
select test_reject('select test_allocate(30,40,array[50,51])','OPS_TRANSPORT_ASSIGNMENT_CHANGED');
-- Simulate an existing allocation on incomplete service data to test DCS independently.
insert into public.ops_transfer_allocations(component_id,service_id,dated_inventory_id,booking_id,passenger_ids,quantity,allocated_by)
 values(test_id(40),test_id(30),test_id(11),test_id(1),array[test_id(50),test_id(51)],2,'TEST-OPS');
select test_reject('select test_checkoff(40,1,50,''{"acceptance":"ACCEPTED"}'')','OPS_TRANSPORT_ALLOCATION_NOT_PUBLISHED');
rollback to complete_assignment;
update public.vehicle_assignments set end_time=null where id=test_id(30);
select test_reject('select test_allocate(30,40,array[50,51])','OPS_TRANSPORT_ASSIGNMENT_CHANGED');
rollback to complete_assignment;
update public.vehicle_assignments set updated_at=null where id=test_id(30);
select test_reject('select test_allocate(30,40,array[50,51])','OPS_TRANSPORT_ASSIGNMENT_CHANGED');
rollback to complete_assignment;
commit;
select test_reject('select test_allocate(31,40,array[50,51])','OPS_TRANSPORT_ALLOCATION_ROUTE_MISMATCH');
select test_reject('select test_allocate(32,40,array[50,51])','OPS_TRANSPORT_ALLOCATION_MANUAL_LOAD');
select test_reject('select test_allocate(30,40,array[50,53])','OPS_TRANSPORT_ALLOCATION_PASSENGERS_INVALID');
select test_reject('select test_allocate(30,40,array[50,50])','OPS_TRANSPORT_ALLOCATION_PASSENGERS_INVALID');
select test_require((test_allocate(30,40,array[50,51])->>'allocatedCount')::int=2,'two actual selected passengers');
select test_require((test_allocate(30,40,array[50,51])->>'alreadyAllocated')::boolean,'retry does not consume seats');
select test_require((test_allocate(30,40,array[51,50])->>'alreadyAllocated')::boolean,'order does not change a retry');
select test_reject('select test_allocate(30,40,array[50,52])','OPS_TRANSPORT_ALLOCATION_UNVERIFIED');
select test_reject('select test_allocate(30,40,array[50,50])','OPS_TRANSPORT_ALLOCATION_PASSENGERS_INVALID');
select test_require((select passenger_ids=array[test_id(50),test_id(51)] from public.ops_transfer_allocations where component_id=test_id(40)),'mismatched retry preserves original passengers');
select test_reject('update public.vehicle_assignments set status=null where id=test_id(30)','OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST');
select test_reject('select test_allocate(30,41,array[53,54])','OPS_TRANSPORT_CAPACITY_EXCEEDED');
select test_reject('select test_allocate(30,42,array[50])','OPS_TRANSPORT_ALLOCATION_PASSENGER_CONFLICT');
select test_reject('update public.vehicle_assignments set route_id=''other'' where id=test_id(30)','OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST');
select test_reject('update public.altea_booking_components set quantity=1 where id=test_id(40)','OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST');
select test_reject('update public.altea_bookings set status=''cancelled'' where id=test_id(1)','OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST');
select test_reject('delete from public.altea_passengers where id=test_id(50)','OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST');
select test_reject('update public.inventory_dated_inventory set service_date=service_date+1 where id=test_id(11)','OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST');
select test_reject('select test_checkoff(40,1,50,''{"acceptance":"ACCEPTED"}'')','OPS_TRANSPORT_ALLOCATION_NOT_PUBLISHED');
select test_require((test_allocate(30,43,array[55])->>'allocatedCount')::int=3,'capacity filled');
select test_require((test_allocate(30,43,array[]::int[],true)->>'allocatedCount')::int=2,'release restores load');
update public.vehicle_assignments set status='SCHEDULED' where id=test_id(30);
select test_reject('select test_checkoff(40,1,52,''{"acceptance":"ACCEPTED"}'')','OPS_TRANSPORT_ALLOCATION_NOT_FOUND');
select test_reject('select test_checkoff(40,1,50,''{"seat":"1A"}'')','OPS_TRANSPORT_DCS_CHECKOFF_ONLY');
select test_require((test_checkoff(40,1,50,'{"acceptance":"ACCEPTED","bags":2,"weight":30}') ->>'ok')::boolean,'published allocation check-off');
select test_require((select payload->'transferDcs'->test_id(40)::text->>'acceptance'='ACCEPTED' from public.altea_passengers where id=test_id(50)),'check-off persisted on correct component');
select test_reject('select test_allocate(30,40,array[]::int[],true)','OPS_TRANSPORT_ALLOCATION_DCS_ACTIVE');
select test_require((select count(*)=1 from public.ops_transfer_allocations),'one allocation remains');
select test_require((select count(*)=3 from public.ops_transport_events),'allocation and release audited');
delete from public.altea_passengers where id=test_id(54);
select test_require(not exists(select 1 from public.altea_passengers where id=test_id(54)),'unallocated passenger delete preserved');
delete from public.altea_booking_components where id=test_id(41);
select test_require(not exists(select 1 from public.altea_booking_components where id=test_id(41)),'unallocated component delete preserved');
reset role;
select 'OPS-03 SQL acceptance passed' as result;
