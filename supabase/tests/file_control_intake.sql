-- Disposable local database only, with two synthetic agent_users and an empty intake.
begin;
do $$
begin
 if (select count(*) from public.agent_users)<2 or exists(select from public.file_control_items)
    or not exists(select from storage.buckets where id='skandi-file-control-intake' and not public)
 then raise exception 'Use an empty fixture database with two staff accounts'; end if;
 perform set_config('test.owner',(select min(id::text) from public.agent_users),true);
 perform set_config('test.other',(select max(id::text) from public.agent_users),true);
 if has_table_privilege('authenticated','public.file_control_items','SELECT')
    or has_table_privilege('anon','public.file_control_events','SELECT')
    or has_function_privilege('authenticated','public.file_control_claim()','EXECUTE')
    or has_function_privilege('anon','public.file_control_scan_result(uuid,bigint,text,boolean,text)','EXECUTE')
    or has_table_privilege('service_role','public.file_control_events','UPDATE')
 then raise exception 'Excess privileges'; end if;
end $$;
set local role service_role;
do $$
declare a uuid:=current_setting('test.owner'); b uuid:=current_setting('test.other');
 h text:=repeat('a',64); f public.file_control_items%rowtype; first_id uuid; i int; owner_id uuid; item uuid;
begin
 for i in 1..6 loop
   item:=gen_random_uuid();
   owner_id:=case when i in (3,4) then b else a end;
   insert into public.file_control_items(id,owner_agent_user_id,original_name,display_name,object_path,bytes,expected_sha256)
    values(item,owner_id,'a.txt','a.txt',owner_id::text||'/'||item::text,5,h);
   update public.file_control_items set state='QUEUED' where id=item;
   select * into strict f from public.file_control_claim();
   if exists(select from public.file_control_claim()) or public.file_control_finish(item,gen_random_uuid(),h,5,'{"restricted":false}',null)
   then raise exception 'Invalid lease'; end if;
   if i=6 then
     for j in 1..3 loop
       update public.file_control_items set lease_until=now()-interval '1 second' where id=item;
       perform public.file_control_claim();
     end loop;
     if (select state from public.file_control_items where id=item)<>'ERROR' then raise exception 'Retry limit'; end if;
     continue;
   end if;
   if not public.file_control_finish(item,f.lease_token,h,case when i=5 then 4 else 5 end,'{"restricted":false}',null)
     then raise exception 'Lease lost'; end if;
   select * into strict f from public.file_control_items where id=item;
   if i in (4,5) then
      if f.state<>(case when i=4 then 'RESTRICTED' else 'ERROR' end) then raise exception 'Unsafe content'; end if;
      continue;
   end if;
   if f.state<>'AWAITING_SCAN' or public.file_control_scan_result(item,1,h,true,'fixture')
       or public.file_control_scan_result(item,f.revision,repeat('b',64),true,'fixture')
       or not public.file_control_scan_result(item,f.revision,h,i<>3,'fixture')
       or public.file_control_scan_result(item,f.revision,h,true,'fixture')
     then raise exception 'Scan binding'; end if;
   select * into strict f from public.file_control_items where id=item;
   if i=1 then
     first_id:=item;
     if f.state<>'REVIEW' or f.revision<>5 then raise exception 'Scan state'; end if;
     update public.file_control_items set state='FILED' where id=item;
     update public.file_control_items set state='ROUTING',destination='DOCUNET',reviewed_at=now() where id=item;
     update public.file_control_items set state='LINKED',target_id=gen_random_uuid(),target_revision_id=gen_random_uuid(),linked_at=now() where id=item;
     update public.file_control_items set state='RELEASED',released_at=now() where id=item;
     if (select count(*) from public.file_control_events where item_id=item)<>9 then raise exception 'Audit log'; end if;
   elsif i=2 and (f.duplicate_of is distinct from first_id or f.state<>'DUPLICATE') then raise exception 'Duplicate';
   elsif i=3 and (f.duplicate_of is not null or f.state<>'RESTRICTED') then raise exception 'Owner boundary';
   end if;
 end loop;
end $$;

-- Both files can finish hashing before the first scan. An accepted verdict
-- on the copy does not imply that the database released it for download.
do $$
declare
 owner_id uuid:=current_setting('test.owner');
 h text:=repeat('b',64);
 original_id uuid:=gen_random_uuid();
 copy_id uuid:=gen_random_uuid();
 item uuid;
 job public.file_control_items%rowtype;
begin
 foreach item in array array[original_id,copy_id] loop
   insert into public.file_control_items(id,owner_agent_user_id,original_name,display_name,object_path,bytes,expected_sha256)
    values(item,owner_id,'copy.txt','copy.txt',owner_id::text||'/'||item::text,5,h);
   update public.file_control_items set state='QUEUED' where id=item;
   select * into strict job from public.file_control_claim();
   if not public.file_control_finish(item,job.lease_token,h,5,'{"restricted":false}',null) then raise exception 'Copy lease lost'; end if;
 end loop;
 select * into strict job from public.file_control_items where id=copy_id;
 if job.duplicate_of is distinct from original_id or public.file_control_scan_result(copy_id,job.revision,h,true,'fixture')
 then raise exception 'Copy must wait for the original'; end if;
 if not public.file_control_scan_result(original_id,(select revision from public.file_control_items where id=original_id),h,false,'fixture')
 then raise exception 'Original scan failed'; end if;
 if not public.file_control_scan_result(copy_id,job.revision,h,true,'fixture') then raise exception 'Copy scan failed'; end if;
 if not exists(select from public.file_control_items where id=copy_id and revision=job.revision+1 and state='RESTRICTED')
 then raise exception 'Copy must inherit the original restriction'; end if;
end $$;
rollback;
