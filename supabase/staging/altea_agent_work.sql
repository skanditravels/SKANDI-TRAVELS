-- RES-03/05/06. Review and deploy separately. No changes to supplier orders or payments.
begin;
create table if not exists public.altea_workspace_presence (
  booking_id uuid not null references public.altea_bookings on delete cascade,
  agent_id uuid not null references public.agent_users on delete cascade,
  seen_at timestamptz not null default now(),
  primary key(booking_id,agent_id)
);
alter table public.altea_workspace_presence enable row level security;
revoke all on public.altea_workspace_presence from public, anon, authenticated;
grant select,insert,update,delete on public.altea_workspace_presence to service_role;
create unique index if not exists altea_work_identity_v1 on public.altea_queue_items
  (booking_id,(payload->>'workKey')) where queue_category='RES_WORK';
create index if not exists altea_work_search_v1 on public.altea_queue_items
  (queue_number,status,priority,updated_at) where queue_category='RES_WORK';

-- Staff identity and authority are supplied by the protected Wix facade only.
create or replace function public.altea_agent_work_v1(p_actor uuid,p_command text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  b public.altea_bookings%rowtype;
  other public.altea_bookings%rowtype;
  task public.altea_queue_items%rowtype;
  who uuid;
  selected_ids uuid[];
  has_external boolean:=false;
  ref text;
  result jsonb;
  op text:=p_command;
  v_queue text:=p_data->>'queue';
  note text:=left(trim(p_data->>'note'),600);
  v_code text:=p_data->>'service';
  v_due timestamptz:=nullif(p_data->>'due','')::timestamptz;
  k text:=p_data->>'key';
  event jsonb;
begin
  if p_actor is null or not exists(select 1 from public.agent_users where id=p_actor and active is true)
  then raise exception 'STAFF_REQUIRED'; end if;
  if op='SWEEP' then
    -- Explicit, repeatable refresh. Keep ownership, staff notes and closed work intact.
    with flags as (
      select a.id,a.booking_reference,a.pnr_locator,a.departure_date,q.* from public.altea_bookings a
      cross join lateral (values
        ('Q01','New reservation',a.status in ('draft','cart') and a.assigned_agent_user_id is null,45),
        ('Q02','Check customer payment',a.status not in ('draft','cart','cancelled') and a.payment_status in ('unpaid','payment_pending','payment_authorized'),20),
        ('Q03','Check airline ticketing',a.status='confirmed' and a.ticketing_status='pending' and a.product_type not in ('HOTEL_ONLY','EXCURSION_ONLY','CAR_RENTAL_ONLY'),15),
        ('Q04','Review schedule change',a.payload->>'scheduleChanged'='true',10),
        ('Q05','Supplier confirmation outstanding',a.status='warning' or exists(select 1 from public.altea_booking_components c where c.booking_id=a.id and upper(c.status) in ('PENDING','REQUESTED','HOLDING')),25),
        ('Q06','Check refund',a.payment_status in ('refund_pending','refund_required') or a.payload->>'customerRefundRequired'='true',15),
        ('Q07','Passenger information missing',a.status in ('confirmed','ticketed') and (nullif(trim(a.customer_email),'') is null or exists(select 1 from public.altea_passengers x where x.booking_id=a.id and (x.apis_status in ('manual_review','failed') or nullif(trim(x.last_name),'') is null))),35),
        ('Q09','Pre-departure review',a.status in ('ticketed','confirmed') and a.departure_date between current_date and current_date+3,12),
        ('Q10','Reconcile supplier outcome',a.payload->>'reconciliationRequired'='true' or exists(select 1 from public.altea_sync_events x where x.entity_id::text=a.supplier_order_id and x.status in ('failed','pending')),5)
      ) q(code,label,needed,rank)
      where q.needed and (a.status<>'cancelled' or q.code in ('Q06','Q10'))
    )
    insert into public.altea_queue_items(booking_id,booking_reference,pnr_locator,queue_category,queue_number,priority,title,payload)
      select id,booking_reference,pnr_locator,'RES_WORK',code,rank,label,
        jsonb_build_object('workKey','auto-'||code,'kind','exception','due',case when code='Q09' then departure_date::timestamptz else now()+interval '1 hour' * (case when rank<=15 then 1 else 24 end) end)
      from flags on conflict do nothing;
    return jsonb_build_object('refreshed',true);
  end if;
  if op='QUEUE' then
    select coalesce(jsonb_agg(to_jsonb(z)),'[]'::jsonb) into result from (
      select q.id,q.booking_id,q.booking_reference,q.queue_number,q.priority,q.title,q.description,
        q.status,q.updated_at,q.payload,q.assigned_agent_user_id=p_actor as mine,coalesce(u.sk_id,u.display_name) as owner
      from public.altea_queue_items q left join public.agent_users u on u.id=q.assigned_agent_user_id
      where q.queue_category='RES_WORK' and (coalesce(v_queue,'')='' or q.queue_number=v_queue)
        and (nullif(p_data->>'bookingId','') is null or q.booking_id=(p_data->>'bookingId')::uuid)
        and (p_data->>'mine' is distinct from 'true' or q.assigned_agent_user_id=p_actor)
        and (p_data->>'closed'='true' or q.status in ('open','working','transferred'))
      order by (q.status in ('done','cancelled')), (q.payload->>'due')::timestamptz<now() desc nulls last,
        q.priority,(q.payload->>'due')::timestamptz nulls last,q.id limit 101 offset greatest(0,coalesce((p_data->>'offset')::int,0))
    ) z;
    return jsonb_build_object('items',result);
  end if;
  if op='LINK' then
    -- Acquire both rows in stable order even for reciprocal links.
    perform 1 from public.altea_bookings where id=(p_data->>'bookingId')::uuid or booking_reference=upper(p_data->>'reference') order by id for update;
  end if;
  select * into strict b from public.altea_bookings where id=(p_data->>'bookingId')::uuid for update;
  if op='PRESENCE' then
    delete from public.altea_workspace_presence where booking_id=b.id and seen_at<now()-interval '90 seconds';
    insert into public.altea_workspace_presence(booking_id,agent_id) values (b.id,p_actor)
      on conflict(booking_id,agent_id) do update set seen_at=now();
    return jsonb_build_object('version',b.updated_at,'others',coalesce((select jsonb_agg(coalesce(u.sk_id,u.display_name))
      from public.altea_workspace_presence e join public.agent_users u on e.agent_id=u.id
      where e.booking_id=b.id and e.agent_id<>p_actor),'[]'::jsonb));
  end if;
  if op='ADD' then
    if v_queue is null or v_queue !~ '^Q(0[1-9]|1[0-2])$' or k is null or k !~ '^[a-zA-Z0-9_-]{8,100}$' or coalesce(note,'')='' then raise exception 'TASK_INVALID';end if;
    if v_queue='Q08' and (coalesce(v_code,'') not in ('WCHR','WCHS','WCHC','MEAL','PETC','AVIH','UMNR','MEDA','SPEQ','BSCT','XBAG','OSI','OTHER')
        or not exists(select 1 from public.altea_passengers where id=(p_data->>'passengerId')::uuid and booking_id=b.id)
        or not exists(select 1 from public.altea_segments where id=(p_data->>'segmentId')::uuid and booking_id=b.id))
      then raise exception 'SERVICE_SCOPE_INVALID'; end if;
    insert into public.altea_queue_items(booking_id,booking_reference,pnr_locator,queue_category,queue_number,priority,title,description,payload)
      values (b.id,b.booking_reference,b.pnr_locator,'RES_WORK',v_queue,case when v_due<now()+interval '1 hour' then 10 else 40 end,
      case when v_queue='Q08' then 'Service · '||v_code else left(note,85) end,note,
      jsonb_build_object('kind',case when v_queue='Q08' then 'service' else 'task' end,'workKey',k,'due',v_due,
      'service',v_code,'passenger',p_data->>'passengerId','segment',p_data->>'segmentId','supplierStatus',case when v_queue='Q08' then 'LOCAL' end))
      on conflict do nothing returning * into task;
    if not found then raise exception 'TASK_EXISTS';end if;
    event:=jsonb_build_object('id',task.id,'queue',v_queue,'service',v_code);
  elsif op='TASK' then
    select * into strict task from public.altea_queue_items where id=(p_data->>'taskId')::uuid and booking_id=b.id and queue_category='RES_WORK' for update;
    if task.updated_at is distinct from (p_data->>'version')::timestamptz or task.status in ('done','cancelled') then raise exception 'WORK_CHANGED';end if;
    if task.assigned_agent_user_id is not null and task.assigned_agent_user_id<>p_actor and p_data->>'supervisor' is distinct from 'true' then raise exception 'CLAIM_REQUIRED'; end if;
    who:=p_actor;
    case p_data->>'decision'
      when 'CLAIM' then task.status:='working';
      when 'TRANSFER' then
        select id into strict who from public.agent_users where upper(sk_id)=upper(p_data->>'assignee') and active is true and authorized is not false and
          (permission_preset='all' or to_jsonb(allowed_apps) ? 'altea' or to_jsonb(permission_keys) ?| array['altea','sales','dcs','occ_controller','system-admin']);
        if coalesce(note,'')='' then raise exception 'NOTE_REQUIRED';end if;
        task.status:='transferred';
      when 'ESCALATE' then task.priority:=1;task.queue_number:='Q12';task.status:='open';who:=null;
      when 'DONE' then
        if task.queue_number='Q12' and p_data->>'supervisor' is distinct from 'true' then raise exception 'SUPERVISOR_REQUIRED';end if;
        if coalesce(note,'')='' then raise exception 'NOTE_REQUIRED';end if;
        if task.payload->>'kind'='service' and task.payload->>'supplierStatus' not in ('VERIFIED','DECLINED','WITHDRAWN') then raise exception 'SERVICE_UNRESOLVED';end if;
        task.status:='done';
      when 'EVIDENCE' then
        if task.payload->>'kind'<>'service' or coalesce(p_data->>'supplierStatus','') not in ('SUBMITTED','VERIFIED','DECLINED','WITHDRAWN') or coalesce(note,'')='' then raise exception 'EVIDENCE_REQUIRED';end if;
        task.payload:=task.payload||jsonb_build_object('supplierStatus',p_data->>'supplierStatus','evidence',note,'recordedBy',p_actor,'recordedAt',now());
      else raise exception 'INVALID_ACTION';
    end case;
    update public.altea_queue_items set priority=task.priority,queue_number=task.queue_number,status=task.status,assigned_agent_user_id=who,
      updated_at=clock_timestamp(),payload=task.payload||jsonb_build_object('lastNote',coalesce(nullif(note,''),task.payload->>'lastNote')) where id=task.id;
    event:=jsonb_build_object('id',task.id,'decision',p_data->>'decision','owner',who,'note',note,'supplierStatus',p_data->>'supplierStatus');
  elsif op in ('LINK','COPY','SPLIT') then
    if b.updated_at is distinct from (p_data->>'version')::timestamptz then raise exception 'WORK_CHANGED';end if;
    if op='LINK' then
      select * into strict other from public.altea_bookings where booking_reference=upper(p_data->>'reference') and id<>b.id;
      if exists(select 1 from public.altea_pnr_history where booking_id=b.id and event_type='AGENT_LINK' and payload->>'relatedId'=other.id::text)
        then raise exception 'ALREADY_LINKED';end if;
    else
      if k is null or k !~ '^[A-Za-z0-9_-]{8,100}$' or exists(select 1 from public.altea_pnr_history where booking_id=b.id and payload->>'operationKey'=k)
        then raise exception 'DUPLICATE_REQUEST'; end if;
      if op='SPLIT' then
        -- No supplier, payment, inventory, documents or issued passenger rights can be moved by this operation.
        if to_regclass('public.altea_external_experience_offers') is not null then
          execute 'select exists(select 1 from public.altea_external_experience_offers where booking_id=$1)' into has_external using b.id;
        end if;
        if has_external or b.supplier_booking_reference is not null or b.supplier_offer_id is not null
          or b.status is distinct from 'draft' or b.payment_status is distinct from 'unpaid' or b.cart_id is not null or b.supplier_order_id is not null or b.payment_reference is not null
          or b.supplier is distinct from 'SKANDI' or coalesce(b.total_amount,0)<>0 or b.customer_member_id is not null
          or exists(select 1 from public.altea_booking_components where booking_id=b.id)
          or exists(select 1 from public.altea_segments where booking_id=b.id)
          or exists(select 1 from public.altea_documents where booking_id=b.id)
          or exists(select 1 from public.altea_booking_documents where booking_id=b.id)
          or exists(select 1 from public.altea_queue_items where booking_id=b.id and payload->>'kind'='service')
          then raise exception 'LIVE_SPLIT_FORBIDDEN';end if;
        perform 1 from public.altea_passengers where booking_id=b.id for update;
        select array_agg(distinct id::uuid) into selected_ids from jsonb_array_elements_text(p_data->'passengers') x(id);
        if selected_ids is null or (select count(*) from public.altea_passengers where booking_id=b.id and id=any(selected_ids))<>cardinality(selected_ids)
          or exists(select 1 from public.altea_passengers where booking_id=b.id and (supplier_passenger_id is not null or pax_type<>'ADT' or seat_number is not null or checkin_status not in ('not_checked_in','pending')))
          or not exists(select 1 from public.altea_passengers where booking_id=b.id and not(id=any(selected_ids)))
          then raise exception 'SPLIT_PARTY_INVALID';end if;
      end if;
      ref:='SK'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
      insert into public.altea_bookings(booking_reference,pnr_locator,booking_type,product_type,origin,destination,departure_date,return_date,
        currency,total_amount,source_page,created_by_agent_user_id,payload)
        values(ref,ref,'SKANDI_LOCAL',b.product_type,b.origin,b.destination,b.departure_date,b.return_date,b.currency,0,'ALTEA_RESERVATIONS',p_actor,
        jsonb_build_object('requiresRequote',true,'itineraryPlan',(select coalesce(jsonb_agg(jsonb_build_object('segmentType',segment_type,'origin',origin,'destination',destination,
          'departureDate',start_date,'returnDate',end_date,'flightNumber',flight_number,'hotelName',hotel_name) order by start_date,start_time),'[]'::jsonb)
          from public.altea_segments where booking_id=b.id and upper(status) not in ('CANCELLED','REMOVED','VOID')))) returning * into other;
      if op='SPLIT' then
        update public.altea_passengers set booking_id=other.id,updated_at=now() where booking_id=b.id and id=any(selected_ids);
        update public.altea_bookings set updated_at=clock_timestamp() where id=b.id;
      end if;
    end if;
    insert into public.altea_pnr_history(booking_id,event_type,payload,created_by_agent_user_id)
      values(other.id,'AGENT_'||op,jsonb_build_object('relatedId',b.id,'reference',b.booking_reference),p_actor);
    event:=jsonb_build_object('relatedId',other.id,'reference',other.booking_reference,'operationKey',k,'moved',selected_ids);
  else raise exception 'INVALID_WORK_ACTION'; end if;
  insert into public.altea_pnr_history(booking_id,event_type,payload,created_by_agent_user_id)
    values (b.id,'AGENT_'||op,event,p_actor);
  return jsonb_build_object('saved',true,'detail',event);
end $$;
revoke all on function public.altea_agent_work_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.altea_agent_work_v1(uuid,text,jsonb) to service_role;
commit;
