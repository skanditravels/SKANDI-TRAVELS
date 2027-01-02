-- Staging only. No member, HR access, real signature, email or employee is created.
begin;
do $check$
declare
  identity_id uuid:=gen_random_uuid();
  challenge uuid:=gen_random_uuid();
  application uuid:=gen_random_uuid();
  actor uuid:=gen_random_uuid();
  mailbox text:=identity_id::text||'@example.invalid';
  version_at timestamptz:=clock_timestamp();
  offer jsonb;
  packet uuid;
  doc uuid;
  receipt jsonb;
  decision text;
  vacancy text:='JOB-TEST-'||identity_id;
  proposal jsonb:=jsonb_build_object('offerReview',jsonb_build_object('author',identity_id,'deadline',current_date+1,'startDate',current_date+3));
begin
  if to_regclass('public.employee_central_work') is null or
    to_regprocedure('public.apply_employee_central_assignment(uuid,integer,jsonb)') is null then
    raise exception 'Employee Central dependency missing';
  end if;
  insert into public.career_applicant_access_codes(id,member_id,active,status,entity_id,payload)
    values(challenge,mailbox,true,'PENDING',repeat('a',64),jsonb_build_object('expiresAt',now()+interval '5 minutes'));
  if public.consume_career_applicant_code(challenge,repeat('b',64)) then raise exception 'Wrong code accepted'; end if;
  if public.consume_career_applicant_code(challenge,repeat('a',64)) is not true then raise exception 'Valid code rejected'; end if;
  if public.consume_career_applicant_code(challenge,repeat('a',64)) then raise exception 'Code reused'; end if;
  insert into public.career_candidate_profiles(id,email,email_verified_at) values(identity_id,mailbox,now());
  insert into public.career_positions(position_id,title,active,payload) values(vacancy,'Capacity check',false,
    jsonb_build_object('requisition',jsonb_build_object('headcount',1),'review',jsonb_build_object('approvedBy',actor)));
  foreach decision in array array['NOT_APPROVED','ACKNOWLEDGED','CAPACITY'] loop
    application:=gen_random_uuid();
    insert into public.career_applicant_accounts(id,position_id,applicant_id,email,status,candidate_profile_id,submission_key,payload,updated_at)
      values(application,vacancy,'TEST-'||application,mailbox,'interview',identity_id,application::text,proposal,version_at) returning updated_at into version_at;
    offer:=public.issue_career_offer(application,version_at,actor,'{}',current_date+1,current_date+3,'Test document');
    if decision='CAPACITY' then
      if offer->>'reason' is distinct from 'CAPACITY' then raise exception 'Headcount exceeded'; end if;
      continue;
    end if;
    if offer->>'ok' is distinct from 'true' then raise exception 'Cannot issue'; end if;
    select id into strict packet from public.career_document_packets where packet_id=offer->>'packetId';
    select id into strict doc from public.career_documents where document_id=offer->>'documentId';
    receipt:=public.record_career_document_decision(application,packet,doc,decision,
      'storage://skandi-private-assets/careers/signatures/'||application||'/'||gen_random_uuid()||'.png','','Test Applicant','Applicant',mailbox);
    if receipt->>'ok' is distinct from 'true' then raise exception 'Decision lost'; end if;
    if not exists(select 1 from public.document_acknowledgements where entity_id=offer->>'documentId' and status=decision and member_id=mailbox)
      then raise exception 'Receipt missing'; end if;
    if public.record_career_document_decision(application,packet,doc,decision,
      'storage://skandi-private-assets/careers/signatures/test.png','','Test Applicant','Applicant',mailbox)->>'ok'='true'
      then raise exception 'Duplicate decision'; end if;
  end loop;
end $check$;
rollback;
