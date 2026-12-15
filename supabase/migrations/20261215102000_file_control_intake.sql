-- File Control Cloud. This is the only installation migration.
-- The original docs/file-control-cloud/001-foundation.sql is historical.
-- Never expose this bucket to an existing client Storage policy.
-- Existing Media Control and DocuNet remain authoritative.
begin;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('skandi-file-control-intake','skandi-file-control-intake',false,16777216,array['application/octet-stream']);
-- No client storage policies. Only server-created signed upload/read URLs.
create table public.file_control_items (
 id uuid primary key,
 owner_agent_user_id uuid not null references public.agent_users(id),
 object_path text not null unique,
 original_name text not null check(length(original_name) between 1 and 240),
 display_name text not null check(length(display_name) between 1 and 240),
 folder_path text not null default '99_INBOX_AND_TRIAGE',
 bytes bigint not null check(bytes between 1 and 16777216),
 expected_sha256 text not null check(expected_sha256 ~ '^[a-f0-9]{64}$'),
 sha256 text check(sha256 ~ '^[a-f0-9]{64}$'),
 state text not null default 'UPLOADING' check(state in ('UPLOADING','QUEUED','PROCESSING','AWAITING_SCAN','REVIEW','FILED','DUPLICATE','RESTRICTED','ERROR','ARCHIVED','ROUTING','LINKED','RELEASED')),
 classification jsonb not null default '{}'::jsonb,
 duplicate_of uuid,
 scan_engine text,
 scanned_at timestamptz,
 destination text check(destination in ('MEDIA','INVENTORY','DOCUNET')),
 target_id uuid,
 target_revision_id uuid,
 reviewed_at timestamptz,
 linked_at timestamptz,
 released_at timestamptz,
 unique(owner_agent_user_id,id),
 foreign key(owner_agent_user_id,duplicate_of) references public.file_control_items(owner_agent_user_id,id),
 canonical_asset_id uuid references public.platform_assets(id),
 attempts integer not null default 0 check(attempts between 0 and 3),
 lease_token uuid,
 lease_until timestamptz,
 error_code text,
 revision bigint not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (object_path=owner_agent_user_id::text||'/'||id::text),
 check (duplicate_of is null or duplicate_of<>id),
 check (state not in ('REVIEW','FILED','DUPLICATE','ARCHIVED','ROUTING','LINKED','RELEASED') or
   (sha256 is not null and sha256=expected_sha256 and scanned_at is not null and scan_engine is not null and
    (classification->'restricted') is not distinct from 'false'::jsonb)),
 check (state not in ('ROUTING','LINKED','RELEASED') or (destination is not null and reviewed_at is not null and duplicate_of is null)),
 check (state not in ('LINKED','RELEASED') or (target_id is not null and linked_at is not null and
  ((destination='DOCUNET' and target_revision_id is not null and canonical_asset_id is null) or
   (destination in ('MEDIA','INVENTORY') and canonical_asset_id is not null)))),
 check ((state='RELEASED')=(released_at is not null))
);
create index file_control_owner_recent on public.file_control_items(owner_agent_user_id,created_at desc,id desc);
create index file_control_owner_hash on public.file_control_items(owner_agent_user_id,sha256) where sha256 is not null;
create index file_control_queue on public.file_control_items(state,lease_until,created_at);
create table public.file_control_events (
 id bigint generated always as identity primary key,
 item_id uuid not null references public.file_control_items(id),
 owner_agent_user_id uuid not null,
 event text not null,
 before_state jsonb,
 after_state jsonb not null,
 created_at timestamptz not null default now()
);
create index file_control_events_item on public.file_control_events(item_id,id desc);
alter table public.file_control_items enable row level security;
alter table public.file_control_events enable row level security;
revoke all on public.file_control_items,public.file_control_events from public,anon,authenticated,service_role;
revoke all on sequence public.file_control_events_id_seq from public,anon,authenticated,service_role;
grant select,insert,update on public.file_control_items to service_role;
grant select,insert on public.file_control_events to service_role;
grant usage,select on sequence public.file_control_events_id_seq to service_role;
create function public.file_control_item_audit() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if (new.id,new.owner_agent_user_id,new.object_path,new.original_name,new.bytes,new.expected_sha256)
       is distinct from (old.id,old.owner_agent_user_id,old.object_path,old.original_name,old.bytes,old.expected_sha256)
       or old.state in ('RESTRICTED','RELEASED','ERROR')
       or (old.state='UPLOADING' and new.state not in ('QUEUED','ERROR'))
       or (old.state='QUEUED' and new.state<>'PROCESSING')
       or (old.state='PROCESSING' and new.state not in ('PROCESSING','AWAITING_SCAN','ERROR','RESTRICTED'))
       or (old.state='AWAITING_SCAN' and new.state not in ('REVIEW','DUPLICATE','RESTRICTED','AWAITING_SCAN','ERROR'))
       or (old.state='REVIEW' and new.state not in ('REVIEW','FILED','ARCHIVED'))
       or (old.state='FILED' and new.state not in ('FILED','REVIEW','ARCHIVED','ROUTING'))
       or (old.state='DUPLICATE' and new.state<>'ARCHIVED')
       or (old.state='ARCHIVED' and new.state not in ('REVIEW','DUPLICATE'))
       or (old.state in ('REVIEW','FILED','DUPLICATE','ARCHIVED','ROUTING','LINKED') and
           (old.sha256,old.duplicate_of,old.scanned_at,old.scan_engine) is distinct from
           (new.sha256,new.duplicate_of,new.scanned_at,new.scan_engine))
       or (old.state='LINKED' and new.state<>'RELEASED')
       or (old.state='ROUTING' and new.state not in ('LINKED','FILED','ROUTING')) then
     raise exception 'FILE_CONTROL_IMMUTABLE';
   end if;
   new.revision=old.revision+1;
   new.updated_at=now();
 end if;
 insert into public.file_control_events(item_id,owner_agent_user_id,event,before_state,after_state)
 values(new.id,new.owner_agent_user_id,case when tg_op='INSERT' then 'PREPARED' else old.state||' → '||new.state end,
 case when tg_op='UPDATE' then jsonb_build_object('state',old.state,'name',old.display_name,'folder',old.folder_path,'classification',old.classification,'revision',old.revision) else null end,
 jsonb_build_object('state',new.state,'name',new.display_name,'folder',new.folder_path,'classification',new.classification,'revision',new.revision,
 'destination',new.destination,'target',new.target_id,'targetRevision',new.target_revision_id,'asset',new.canonical_asset_id,
 'error',new.error_code,'scanner',new.scan_engine,'at',new.scanned_at));
 return new;
end;
$$;
-- AFTER insert (FK exists), BEFORE update (revision is changed atomically).
create trigger file_control_insert_audit after insert on public.file_control_items for each row execute function public.file_control_item_audit();
create trigger file_control_update_audit before update on public.file_control_items for each row execute function public.file_control_item_audit();
create function public.file_control_claim() returns setof public.file_control_items language plpgsql security invoker set search_path='' as $$
begin
 update public.file_control_items set state='ERROR',error_code='RETRY_LIMIT',lease_token=null,lease_until=null
 where state='PROCESSING' and lease_until<now() and attempts>=3;
 update public.file_control_items set state='ERROR',error_code='UPLOAD_EXPIRED'
 where state='UPLOADING' and created_at<now()-interval '24 hours';
 return query
 with next_item as (
 select id from public.file_control_items where attempts<3 and (state='QUEUED' or (state='PROCESSING' and lease_until<now()))
 order by created_at,id for update skip locked limit 1
 )
 update public.file_control_items f set state='PROCESSING',attempts=f.attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes'
 from next_item where f.id=next_item.id returning f.*;
end;
$$;
create function public.file_control_finish(p_id uuid,p_lease uuid,p_hash text,p_bytes bigint,p_classification jsonb,p_error text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare f public.file_control_items%rowtype; existing uuid; next_state text;
begin
 select * into f from public.file_control_items where id=p_id and state='PROCESSING' and lease_token=p_lease and lease_until>now() for update;
 if not found then return false; end if;
 if p_error is not null or p_bytes is distinct from f.bytes or p_hash is distinct from f.expected_sha256 or jsonb_typeof(p_classification->'restricted') is distinct from 'boolean' then
   update public.file_control_items set state='ERROR',error_code=coalesce(p_error,'INTEGRITY_MISMATCH'),lease_token=null,lease_until=null where id=f.id;
   return true;
 end if;
 -- serialize same-owner hash decisions; no information leaks across owners.
 perform pg_advisory_xact_lock(hashtextextended(f.owner_agent_user_id::text||p_hash,0));
 select id into existing from public.file_control_items
 where owner_agent_user_id=f.owner_agent_user_id and sha256=p_hash and id<>f.id and (duplicate_of is null or state='RESTRICTED') and state in ('REVIEW','FILED','RESTRICTED','ARCHIVED','LINKED','RELEASED','ROUTING','AWAITING_SCAN')
 order by (state='RESTRICTED') desc,created_at,id limit 1;
 next_state=case when p_classification->>'restricted'='true' or exists(
   select 1 from public.file_control_items where id=existing and state='RESTRICTED'
 ) then 'RESTRICTED' else 'AWAITING_SCAN' end;
 update public.file_control_items set sha256=p_hash,classification=p_classification,state=next_state,
 duplicate_of=existing,lease_token=null,lease_until=null,error_code=null where id=f.id;
 return true;
end;
$$;
-- Only a trusted scanner can clear a byte-verified item. No browser or Wix RPC.
create index file_control_scans on public.file_control_items(updated_at,id) where state='AWAITING_SCAN';
create function public.file_control_scan_result(p_id uuid,p_revision bigint,p_hash text,p_clean boolean,p_engine text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_clean is null or nullif(trim(p_engine),'') is null or length(p_engine)>100 then return false; end if;
 update public.file_control_items f set
   state=case when not p_clean or exists (
      select 1 from public.file_control_items d where d.id=f.duplicate_of and d.state in ('RESTRICTED','ERROR')
   ) then 'RESTRICTED' when f.duplicate_of is not null then 'DUPLICATE' else 'REVIEW' end,
   scanned_at=now(),scan_engine=p_engine,error_code=case when not p_clean then 'SCAN_BLOCKED' end
 where f.id=p_id and f.revision=p_revision and f.state='AWAITING_SCAN' and f.sha256=p_hash
   and not exists (select 1 from public.file_control_items d where d.id=f.duplicate_of and d.state='AWAITING_SCAN')
   and f.classification->'restricted'='false'::jsonb;
 return found;
end;
$$;
revoke all on function public.file_control_scan_result(uuid,bigint,text,boolean,text) from public,anon,authenticated;
grant execute on function public.file_control_scan_result(uuid,bigint,text,boolean,text) to service_role;
revoke all on function public.file_control_item_audit(),public.file_control_claim(),public.file_control_finish(uuid,uuid,text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.file_control_item_audit(),public.file_control_claim(),public.file_control_finish(uuid,uuid,text,bigint,jsonb,text) to service_role;
commit;
