-- Candidate identity is separate from applications; deploy before the coordinated Careers runtime.
-- No legacy applications are rewritten until the applicant verifies mailbox ownership.
begin;
create table if not exists public.career_candidate_profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email=lower(btrim(email))),
  first_name text not null default '',
  last_name text not null default '',
  phone text not null default '',
  preferred_base text not null default '',
  email_verified_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.career_candidate_profiles enable row level security;
revoke all on public.career_candidate_profiles from anon, authenticated, public;
grant select, insert, update, delete on public.career_candidate_profiles to service_role;
alter table public.career_applicant_accounts add column if not exists candidate_profile_id uuid references public.career_candidate_profiles(id);
alter table public.career_applicant_accounts add column if not exists submission_key text;
create index if not exists ix_career_applications_profile on public.career_applicant_accounts(candidate_profile_id);
create unique index if not exists ux_career_application_submission_key on public.career_applicant_accounts(submission_key) where submission_key is not null;
-- Serialize attempts so parallel guesses cannot bypass the per-code limit.
-- Existing duplicate active rows must be reconciled before creating this index.
create unique index if not exists ux_career_active_access_code_email
  on public.career_applicant_access_codes(lower(member_id))
  where active is true and status='PENDING';
create or replace function public.consume_career_applicant_code(p_id uuid, p_expected_hash text)
returns boolean language plpgsql security invoker set search_path='' as $career$
declare
  challenge public.career_applicant_access_codes%rowtype;
  attempts int;
  max_attempts int;
  expires_at timestamptz;
begin
  if p_expected_hash is null or p_expected_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  select * into challenge from public.career_applicant_access_codes where id=p_id for update;
  if not found or challenge.active is distinct from true or challenge.status is distinct from 'PENDING' then return false; end if;
  begin
    attempts := greatest(0, coalesce((challenge.payload->>'attempts')::int,0));
    max_attempts := least(5,greatest(1,coalesce((challenge.payload->>'maxAttempts')::int,5)));
    expires_at := (challenge.payload->>'expiresAt')::timestamptz;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
    return false;
  end;
  if expires_at is null or expires_at<=clock_timestamp() or attempts>=max_attempts then
    update public.career_applicant_access_codes set active=false,status=case when attempts>=max_attempts then 'LOCKED' else 'EXPIRED' end,updated_at=clock_timestamp() where id=p_id;
    return false;
  end if;
  if challenge.entity_id is distinct from p_expected_hash then
    attempts := attempts+1;
    update public.career_applicant_access_codes set payload=coalesce(payload,'{}'::jsonb)||jsonb_build_object('attempts',attempts),active=attempts<max_attempts,status=case when attempts>=max_attempts then 'LOCKED' else 'PENDING' end,updated_at=clock_timestamp() where id=p_id;
    return false;
  end if;
  update public.career_applicant_access_codes set active=false,status='USED',payload=coalesce(payload,'{}'::jsonb)||jsonb_build_object('usedAt',clock_timestamp()),updated_at=clock_timestamp() where id=p_id;
  return true;
end;
$career$;
revoke all on function public.consume_career_applicant_code(uuid,text) from public, anon, authenticated;
grant execute on function public.consume_career_applicant_code(uuid,text) to service_role;
-- Offer issue and document decision are transactional and service-role-only.
create or replace function public.issue_career_offer(p_candidate_id uuid,p_expected_updated_at timestamptz,p_actor uuid,p_offer_details jsonb,p_deadline date,p_start_date date,p_body_html text)
returns jsonb language plpgsql security invoker set search_path='' as $career$
declare c public.career_applicant_accounts%rowtype;
  opening public.career_positions%rowtype;
  seats integer;
  doc_key text := 'OFFER-'||p_candidate_id::text;
  packet_key text := 'OFFER-PACKET-'||p_candidate_id::text;
  now_at timestamptz := clock_timestamp();
begin
  select * into c from public.career_applicant_accounts where id=p_candidate_id for update;
  if not found or c.updated_at is distinct from p_expected_updated_at or upper(c.status) in ('HIRED','REJECTED','WITHDRAWN') or c.payload#>>'{recruitingOffer,packetId}' is not null
    or p_deadline is null or p_deadline<current_date or p_start_date is null or p_actor is null or p_body_html is null or length(p_body_html)>30000 then return jsonb_build_object('ok',false); end if;
  -- Lock the approved vacancy across reviewers. A signed offer reserves its
  -- seat even after its deadline. Declined and expired unsigned offers do not.
  if c.position_id is not null then
    select * into opening from public.career_positions where position_id=c.position_id for update;
    if found and opening.payload->'requisition' is not null then
      if nullif(opening.payload#>>'{review,approvedBy}','') is null
        or nullif(c.payload#>>'{offerReview,author}','') is null
        or c.payload#>>'{offerReview,author}'=p_actor::text
        or (c.payload#>>'{offerReview,deadline}')::date is distinct from p_deadline
        or (c.payload#>>'{offerReview,startDate}')::date is distinct from p_start_date then
          return jsonb_build_object('ok',false,'reason','REVIEW');
      end if;
      seats:=(opening.payload#>>'{requisition,headcount}')::integer;
      if seats is null or seats<=(
        select count(*) from public.career_applicant_accounts a
        where a.position_id=c.position_id and a.id<>c.id and (
          upper(a.status)='HIRED' or
          (upper(a.status)='OFFER' and exists(
            select 1 from public.career_documents d
            where d.candidate_id=a.id::text and d.document_id=a.payload#>>'{recruitingOffer,documentId}'
            and (upper(d.verification_status) in ('ACKNOWLEDGED','VERIFIED')
              or (upper(d.verification_status)='REQUESTED' and (a.payload#>>'{recruitingOffer,acceptanceDeadline}')::date>=current_date))
          ))
        )
      ) then return jsonb_build_object('ok',false,'reason','CAPACITY'); end if;
    elsif c.payload#>'{offerReview,requisition}' is not null and c.payload#>'{offerReview,requisition}'<>'null'::jsonb then
      return jsonb_build_object('ok',false,'reason','REVIEW');
    end if;
  end if;
  insert into public.career_documents(document_id,candidate_id,document_type,title,verification_status,requested_by_agent_user_id,payload,updated_at)
    values(doc_key,c.id::text,'EMPLOYMENT_OFFER','Offer of employment','REQUESTED',p_actor,jsonb_build_object('applicantVisible',true,'action','SIGN','bodyHtml',p_body_html,'acceptanceDeadline',p_deadline),now_at);
  insert into public.career_document_packets(packet_id,candidate_id,email,status,resend_count,created_by_agent_user_id,payload,updated_at)
    values(packet_key,c.id::text,c.email,'CREATED',0,p_actor,jsonb_build_object('documentIds',jsonb_build_array(doc_key),'packetType','EMPLOYMENT_OFFER','title','Employment offer','dueAt',p_deadline),now_at);
  update public.career_applicant_accounts set status='offer',payload=coalesce(payload,'{}'::jsonb)||jsonb_build_object('recruitingOffer',jsonb_build_object('documentId',doc_key,'packetId',packet_key,'offerDetails',coalesce(p_offer_details,'{}'::jsonb),'acceptanceDeadline',p_deadline,'startDate',p_start_date,'issuedAt',now_at)),updated_at=now_at where id=c.id;
  return jsonb_build_object('ok',true,'packetId',packet_key,'documentId',doc_key);
end;
$career$;
revoke all on function public.issue_career_offer(uuid,timestamptz,uuid,jsonb,date,date,text) from public, anon, authenticated;
grant execute on function public.issue_career_offer(uuid,timestamptz,uuid,jsonb,date,date,text) to service_role;

create or replace function public.record_career_document_decision(p_candidate_id uuid,p_packet_id uuid,p_document_id uuid,p_decision text,p_signature_path text,p_comment text,p_signature_name text,p_relationship text,p_email text)
returns jsonb language plpgsql security invoker set search_path='' as $career$
declare c public.career_applicant_accounts%rowtype;
  p public.career_document_packets%rowtype;
  d public.career_documents%rowtype;
  doc_ids jsonb;
  ack_id uuid;
  now_at timestamptz := clock_timestamp();
  all_final boolean;
begin
  select * into c from public.career_applicant_accounts where id=p_candidate_id;
  if not found or lower(c.email) is distinct from lower(p_email) then return jsonb_build_object('ok',false); end if;
  select * into p from public.career_document_packets where id=p_packet_id for update;
  if not found or coalesce(p.candidate_id,'') not in(c.id::text,coalesce(c.applicant_id,'')) or upper(coalesce(p.status,'')) in ('COMPLETED','WITHDRAWN','REVOKED','CANCELLED','ARCHIVED') then return jsonb_build_object('ok',false); end if;
  select * into d from public.career_documents where id=p_document_id for update;
  if not found or coalesce(d.candidate_id,'') not in(c.id::text,coalesce(c.applicant_id,'')) or coalesce(d.payload->>'action','SIGN')<>'SIGN'
    or upper(coalesce(d.verification_status,'')) in ('ACKNOWLEDGED','VERIFIED','NOT_APPROVED','REJECTED')
    or d.payload->>'applicantVisible'='false' then return jsonb_build_object('ok',false); end if;
  doc_ids:=coalesce(p.payload->'documentIds',p.payload->'document_ids','[]'::jsonb);
  if jsonb_typeof(doc_ids)<>'array' or (jsonb_array_length(doc_ids)>0 and not (doc_ids ? d.document_id or doc_ids ? d.id::text)) or (jsonb_array_length(doc_ids)=0 and d.payload->>'applicantVisible' is distinct from 'true') then return jsonb_build_object('ok',false); end if;
  if p.payload->>'packetType'='EMPLOYMENT_OFFER' and (p.payload->>'dueAt' is null or (p.payload->>'dueAt')::date<current_date or p_relationship is distinct from 'Applicant') then return jsonb_build_object('ok',false); end if;
  if p_decision not in ('ACKNOWLEDGED','NOT_APPROVED') or coalesce(p_signature_path,'') not like 'storage://skandi-private-assets/careers/signatures/%' or coalesce(p_signature_name,'')='' then return jsonb_build_object('ok',false); end if;
  insert into public.document_acknowledgements(title,entity_id,member_id,status,body,file_url,active,payload,created_at,updated_at)
    values(d.title||' — '||p_decision,d.document_id,p_email,p_decision,nullif(p_comment,''),p_signature_path,true,
    jsonb_build_object('domain','CAREERS','packetId',p.packet_id,'candidateId',c.id::text,'electronicConsent',true,'signatureName',p_signature_name,'relationship',p_relationship,'executedAt',now_at,'source','SKANDI_CAREERS_HUB'),now_at,now_at) returning id into ack_id;
  update public.career_documents set verification_status=p_decision,updated_at=now_at where id=d.id;
  select not exists(select 1 from public.career_documents x where x.candidate_id in(c.id::text,c.applicant_id)
    and ((jsonb_array_length(doc_ids)>0 and (doc_ids ? x.document_id or doc_ids ? x.id::text)) or (jsonb_array_length(doc_ids)=0 and x.payload->>'applicantVisible'='true'))
    and upper(coalesce(x.verification_status,'')) not in ('ACKNOWLEDGED','VERIFIED','NOT_APPROVED','REJECTED')) into all_final;
  update public.career_document_packets set status=case when all_final then 'COMPLETED' else 'IN_PROGRESS' end,updated_at=now_at where id=p.id;
  if p.payload->>'packetType'='EMPLOYMENT_OFFER' then
    update public.career_applicant_accounts set
      status=case when p_decision='NOT_APPROVED' then 'withdrawn' else status end,
      payload=jsonb_set(payload,'{recruitingOffer,decision}',to_jsonb(p_decision)),
      updated_at=now_at where id=c.id and payload#>>'{recruitingOffer,documentId}'=d.document_id;
  end if;
  return jsonb_build_object('ok',true,'acknowledgementId',ack_id);
end;
$career$;
revoke all on function public.record_career_document_decision(uuid,uuid,uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.record_career_document_decision(uuid,uuid,uuid,text,text,text,text,text,text) to service_role;
commit;
