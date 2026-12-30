-- One reviewed proposal per transaction. Existing staff, shift and service records remain authoritative.
-- This optional server function does not seed or modify operational data on installation.
create or replace function public.ops_publish_plan_v1(p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $function$
declare
  mode_name text := p_data->>'mode';
  actor text := upper(trim(p_data->>'actor'));
  changes jsonb := p_data->'changes';
  edits uuid[];
  item jsonb;
  record_id uuid;
  revision timestamptz;
  target text;
  start_ts timestamptz;
  end_ts timestamptz;
  employee public.agent_users%rowtype;
  shift_row public.roster_shifts%rowtype;
  service public.vehicle_assignments%rowtype;
  saved public.vehicle_assignments%rowtype;
  vehicle public.ops_transport_vehicles%rowtype;
  previous public.ops_transport_vehicles%rowtype;
  role_name text;
  base_name text;
  details jsonb;
  last_day date;
  aliases text[];
begin
  if (mode_name in ('ROSTER','TAIL') and jsonb_typeof(changes)='array') is not true
     or jsonb_array_length(changes) not between 1 and 100 then
    raise exception 'OPS_PLAN_INVALID';
  end if;
  if nullif(actor,'') is null or not exists (
    select 1 from public.agent_users where active and actor in (upper(sk_id),upper(agent_id),upper(id::text))
  ) then raise exception 'OPS_PLAN_STAFF'; end if;
  select array_agg(distinct (v->>'id')::uuid) into edits from jsonb_array_elements(changes) v;
  if cardinality(edits)<>jsonb_array_length(changes) or array_position(edits,null) is not null
     then raise exception 'OPS_PLAN_INVALID'; end if;

  if mode_name='ROSTER' then
    -- Same stable staff locks as transport V2. Recheck all owners against the final proposal.
    for target in select distinct nullif(v->>'employeeId','') from jsonb_array_elements(changes) v order by 1 loop
      if target is not null then perform pg_advisory_xact_lock(hashtextextended('ops-transport-staff:'||target,0)); end if;
    end loop;
    perform id from public.roster_shifts where id=any(edits) order by id for update;
    for item in select value from jsonb_array_elements(changes) loop
      record_id:=(item->>'id')::uuid;
      revision:=nullif(item->>'revision','')::timestamptz;
      start_ts:=(item->>'startAt')::timestamptz;
      end_ts:=(item->>'endAt')::timestamptz;
      target:=nullif(item->>'employeeId','');
      if (start_ts>now() and start_ts<end_ts and end_ts<=start_ts+interval '28 days') is not true
         then raise exception 'OPS_PLAN_TIME'; end if;
      if (item->>'type' in ('duty','sby','rest','training') and length(trim(item->>'label')) between 1 and 80) is not true
         then raise exception 'OPS_PLAN_INVALID'; end if;
      select * into shift_row from public.roster_shifts where id=record_id;
      if (found and (revision is null or shift_row.updated_at is distinct from revision)) or (not found and revision is not null)
         then raise exception 'OPS_PLAN_CHANGED'; end if;
      if shift_row.id is not null and (
         coalesce(shift_row.start_at,shift_row.start_time,'-infinity'::timestamptz)<=now()
         or upper(coalesce(shift_row.status,'')) not in ('OPEN','SCHEDULED','ACTIVE','PUBLISHED')
         or shift_row.booking_reference is not null or shift_row.route_id is not null
         or shift_row.payload->>'sourceServiceId' is not null
         or (coalesce(shift_row.payload->>'opsRosterVersion','')<>'1' and
           coalesce(nullif(shift_row.employee_id,''),nullif(shift_row.employee_ref,''),shift_row.payload->>'skId',shift_row.payload->>'agentId') is not null)
      ) then raise exception 'OPS_PLAN_LOCKED'; end if;
      if target is not null then
        select * into employee from public.agent_users where sk_id=target and active for share;
        if not found then raise exception 'OPS_PLAN_STAFF'; end if;
        base_name:=upper(coalesce(nullif(employee.base_code,''),nullif(employee.station,''),nullif(employee.base,''),employee.country_code,''));
        role_name:=lower(coalesce(nullif(employee.position,''),nullif(employee.job_title,''),nullif(employee.role,''),employee.job_code,'staff'));
        role_name:=case when role_name like '%driver%' then 'driver' when role_name like '%guide%' then 'guide'
          when role_name like '%host%' or role_name like '%transfer%' then 'host'
          else lower(coalesce(nullif(employee.position,''),nullif(employee.job_title,''),nullif(employee.job_code,''),'staff')) end;
        if (coalesce(item->>'base','')<>'' and upper(item->>'base')<>base_name)
           or (coalesce(item->>'role','')<>'' and lower(item->>'role')<>role_name)
           then raise exception 'OPS_PLAN_STAFF'; end if;
        aliases:=array[upper(employee.sk_id),upper(employee.agent_id),upper(employee.id::text)];
        if exists(select 1 from public.vacation_sick_leave_ledger l
           where upper(l.employee_id)=any(aliases) and l.start_date<=( (end_ts-interval '1 microsecond') at time zone 'UTC')::date
           and coalesce(l.end_date,l.start_date)>=(start_ts at time zone 'UTC')::date)
           then raise exception 'OPS_PLAN_LEAVE'; end if;
        if exists(
          with external_work as (
            select employee_id,employee_ref,coalesce(start_at,start_time) a,coalesce(end_at,end_time) b,status,payload from public.crew_assignments
            union all select employee_id,null,start_time,end_time,status,payload from public.driver_assignments
            union all select employee_id,null,start_time,end_time,status,payload from public.tour_assignments
            union all select employee_id,null,start_time,end_time,status,payload from public.airport_duty_assignments
            union all select employee_id,null,start_time,end_time,status,payload from public.vehicle_assignments
              where payload->>'kind' is distinct from 'BUS' or upper(status) in ('SCHEDULED','CONFIRMED')
            union all select m.employee_id,null,s.start_time,s.end_time,s.status,s.payload
              from public.ops_transport_staff m join public.vehicle_assignments s on s.id=m.service_id
              where m.status in ('SCHEDULED','CONFIRMED') and upper(s.status) in ('SCHEDULED','CONFIRMED')
          )
          select 1 from external_work x
          where (upper(x.employee_id)=any(aliases) or upper(x.employee_ref)=any(aliases)
             or upper(coalesce(x.payload->>'skId',x.payload->>'agentId'))=any(aliases))
            and upper(coalesce(x.status,'')) not in ('CANCELLED','CANCELED','VOID','DELETED')
            and coalesce(x.a, (coalesce(x.payload->>'start_at',x.payload->>'startAt',x.payload->>'start_time',x.payload->>'startTime'))::timestamptz,'-infinity')<end_ts
            and coalesce(x.b, (coalesce(x.payload->>'end_at',x.payload->>'endAt',x.payload->>'end_time',x.payload->>'endTime'))::timestamptz,'infinity')>start_ts
        ) then raise exception 'OPS_PLAN_OVERLAP'; end if;
      end if;
      details:=jsonb_build_object('opsRosterVersion',1,'label',trim(item->>'label'),'activityType',item->>'type',
        'requiredRole',item->>'role','baseCode',item->>'base','publishedBy',actor,'publishedAt',now(),
        'status',case when target is null then 'OPEN' else 'SCHEDULED' end);
      if revision is null then
        insert into public.roster_shifts(id,employee_id,employee_ref,start_at,end_at,start_time,end_time,location,assignment_type,status,payload,updated_at)
          values(record_id,target,case when target is not null then employee.id::text end,start_ts,end_ts,start_ts,end_ts,
                 nullif(item->>'base',''),item->>'type',details->>'status',details,clock_timestamp());
      else
        update public.roster_shifts set employee_id=target,employee_ref=case when target is not null then employee.id::text end,
          start_at=start_ts,end_at=end_ts,start_time=start_ts,end_time=end_ts,location=nullif(item->>'base',''),
          assignment_type=item->>'type',status=details->>'status',
          payload=(coalesce(payload,'{}'::jsonb)-'skId'-'agentId')||details,updated_at=clock_timestamp()
          where id=record_id and updated_at=revision;
        if not found then raise exception 'OPS_PLAN_CHANGED'; end if;
      end if;
    end loop;
    if exists(
      select 1 from public.roster_shifts a join public.agent_users u on u.sk_id=a.employee_id
      join public.roster_shifts b on b.id<>a.id
        and (upper(b.employee_id) in (upper(u.sk_id),upper(u.agent_id),upper(u.id::text))
         or upper(b.employee_ref) in (upper(u.sk_id),upper(u.agent_id),upper(u.id::text))
         or upper(coalesce(b.payload->>'skId',b.payload->>'agentId')) in (upper(u.sk_id),upper(u.agent_id),upper(u.id::text)))
      where a.id=any(edits) and upper(coalesce(b.status,'')) not in ('CANCELLED','CANCELED','VOID','DELETED')
       and coalesce(b.start_at,b.start_time,coalesce(b.payload->>'start_at',b.payload->>'startAt',b.payload->>'start_time',b.payload->>'startTime')::timestamptz,'-infinity')<a.end_at
       and coalesce(b.end_at,b.end_time,coalesce(b.payload->>'end_at',b.payload->>'endAt',b.payload->>'end_time',b.payload->>'endTime')::timestamptz,'infinity')>a.start_at
    ) then raise exception 'OPS_PLAN_OVERLAP'; end if;
  else
    -- Narrow, atomic registration change. Never replace the service or rewrite its staff rows.
    perform id from public.ops_transport_vehicles where id in
      (select (v->>'vehicleId')::uuid from jsonb_array_elements(changes) v
       union select (payload->>'vehicleId')::uuid from public.vehicle_assignments where id=any(edits))
      order by id for update;
    perform id from public.vehicle_assignments where id=any(edits) order by id for update;
    for item in select value from jsonb_array_elements(changes) loop
      select * into service from public.vehicle_assignments where id=(item->>'id')::uuid;
      if not found or service.updated_at is null or service.updated_at is distinct from (item->>'revision')::timestamptz
         then raise exception 'OPS_PLAN_CHANGED'; end if;
      if (service.payload->>'kind'='BUS' and service.payload->>'opsTransportVersion'='2'
          and service.payload->>'operatorType'='OWN' and service.status in ('DRAFT','SCHEDULED','CONFIRMED')
          and service.start_time>now() and service.start_time<service.end_time) is not true
         or exists(select 1 from public.ops_transport_no_host_approvals a where a.service_id=service.id and a.service_revision=service.updated_at)
         then raise exception 'OPS_PLAN_LOCKED'; end if;
      select * into previous from public.ops_transport_vehicles where id=(service.payload->>'vehicleId')::uuid;
      if not found then raise exception 'OPS_PLAN_VEHICLE'; end if;
      select * into vehicle from public.ops_transport_vehicles where id=(item->>'vehicleId')::uuid;
      if not found or vehicle.updated_at is distinct from (item->>'vehicleRevision')::timestamptz
         then raise exception 'OPS_PLAN_CHANGED'; end if;
      last_day:=(service.end_time at time zone (service.payload->>'timeZone'))::date;
      if (vehicle.id<>previous.id and vehicle.status='AVAILABLE'
          and upper(vehicle.base_code)=upper(coalesce(nullif(service.payload->>'baseCode',''),previous.base_code))
          and vehicle.service_class=previous.service_class and vehicle.inspection_due>last_day and vehicle.insurance_due>last_day
          and (service.payload->>'passengerCount')::integer between 0 and vehicle.seat_capacity) is not true
         then raise exception 'OPS_PLAN_VEHICLE'; end if;
      update public.vehicle_assignments set updated_at=clock_timestamp(),
        payload=payload||jsonb_build_object('vehicleId',vehicle.id,'vehicleName',vehicle.display_name,'registration',vehicle.registration,
          'seatCapacity',vehicle.seat_capacity,'baseCode',vehicle.base_code,'updatedBy',actor)
        where id=service.id and updated_at=service.updated_at returning * into saved;
      if not found then raise exception 'OPS_PLAN_CHANGED'; end if;
      insert into public.ops_transport_events(vehicle_id,assignment_id,action,actor_staff_id,before_state,after_state)
        values(vehicle.id,service.id,'VEHICLE_REASSIGNED',actor,to_jsonb(service),to_jsonb(saved));
    end loop;
    if exists(
      select 1 from public.vehicle_assignments a join public.vehicle_assignments b on b.id<>a.id
        and b.payload->>'vehicleId'=a.payload->>'vehicleId' and b.start_time<a.end_time and b.end_time>a.start_time
        where a.id=any(edits) and b.payload->>'kind'='BUS' and upper(b.status) in ('DRAFT','SCHEDULED','CONFIRMED')
    ) then raise exception 'OPS_PLAN_OVERLAP'; end if;
  end if;
  return jsonb_build_object('mode',mode_name,'count',cardinality(edits),'ids',edits);
end;
$function$;
revoke all on function public.ops_publish_plan_v1(jsonb) from public,anon,authenticated;
grant execute on function public.ops_publish_plan_v1(jsonb) to service_role;
