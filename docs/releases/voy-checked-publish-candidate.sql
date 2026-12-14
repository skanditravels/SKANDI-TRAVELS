-- PROPOSED / NOT APPLIED / NOT AN AUTOMATIC MIGRATION
-- VOY checked publication candidate; live contract inspected 2026-12-14.
-- Install only after isolated PostgreSQL rehearsal, security review, explicit
-- authorization, verified backups and coordinated server-runtime deployment.
-- Do not execute against production as part of the ordinary application build.
-- Existing function is SECURITY INVOKER and remains the snapshot writer.
-- The expected records must come from the trusted backend's select=* preflight,
-- never from browser-provided row bodies. No staff/member data goes to clients.

begin;

create or replace function magazine_manager.publish_voy_issue_checked(
  p_organization_id uuid,
  p_issue_id text,
  p_wix_member_id text,
  p_expected_issue jsonb,
  p_expected_pages jsonb
)
returns table(issue_id text, revision integer, published_at timestamptz, payload jsonb)
language plpgsql
security invoker
set search_path to ''
set lock_timeout to '3s'
as $function$
declare
  v_issue magazine_manager.voy_issues%rowtype;
  v_expected_issue magazine_manager.voy_issues%rowtype;
  v_actual_pages jsonb;
  v_expected_pages jsonb;
  v_count bigint;
  v_distinct_numbers bigint;
  v_min integer;
  v_max integer;
  v_all_approved boolean;
begin
  -- The existing Wix staff authorization and organization checks happen
  -- before this service-only RPC. This is not a separate permission registry.
  if current_user <> 'service_role' then
    raise exception 'VOY_PUBLISH_ACCESS_DENIED' using errcode = '42501';
  end if;
  if p_organization_id is null or nullif(btrim(p_issue_id),'') is null
    or nullif(btrim(p_wix_member_id),'') is null
    or jsonb_typeof(p_expected_issue) is distinct from 'object'
    or jsonb_typeof(p_expected_pages) is distinct from 'array' then
    raise exception 'VOY_PUBLISH_INVALID_EXPECTATION';
  end if;
  if jsonb_array_length(p_expected_pages) not between 1 and 500 then
    raise exception 'VOY_PUBLISH_INVALID_EXPECTATION';
  end if;
  -- PostgREST normally uses READ COMMITTED. Require it explicitly so the
  -- comparisons observe committed edits that completed while locks waited.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'VOY_PUBLISH_ISOLATION_UNSUPPORTED';
  end if;

  -- Conservative candidate for a low-volume editorial workload: lock tables
  -- in a fixed order. EXCLUSIVE conflicts with DML and SELECT FOR UPDATE,
  -- but ordinary public SELECT queries continue under ACCESS SHARE.
  -- Issue first matches the existing publisher's initial issue-row lock.
  -- Table locks also close the phantom-page INSERT race. A row lock alone
  -- would not prevent a new page from arriving after validation.
  -- Measure lock contention in an isolated rehearsal before acceptance.
  lock table magazine_manager.voy_issues in exclusive mode;
  lock table magazine_manager.voy_pages in exclusive mode;
  lock table magazine_manager.voy_publications in exclusive mode;

  select i.* into v_issue
    from magazine_manager.voy_issues i
    where i.organization_id = p_organization_id and i.issue_id = p_issue_id;
  if not found or v_issue.publish_status not in ('DRAFT','REVIEW','PUBLISHED') then
    raise exception 'VOY_INVALID_ISSUE';
  end if;

  -- Typed conversion normalizes timestamptz representations across the Data
  -- API / Postgres. Compare every saved issue/page column, not just a stamp:
  -- a writer that failed to advance updated_at cannot evade this comparison.
  select * into v_expected_issue
    from jsonb_populate_record(null::magazine_manager.voy_issues,p_expected_issue);
  if to_jsonb(v_issue) is distinct from to_jsonb(v_expected_issue) then
    raise exception 'VOY_PUBLISH_CONFLICT';
  end if;
  select count(*),count(distinct p.page_no),min(p.page_no),max(p.page_no),
         bool_and(p.status in ('APPROVED','PUBLISHED') and p.status is not null),
         coalesce(jsonb_agg(to_jsonb(p) order by p.page_no,p.id),'[]'::jsonb)
    into v_count,v_distinct_numbers,v_min,v_max,v_all_approved,v_actual_pages
    from magazine_manager.voy_pages p
    where p.organization_id = p_organization_id and p.issue_id = p_issue_id;
  if v_count not between 1 and 500 or v_distinct_numbers <> v_count
    or v_min <> 1 or v_max <> v_count or v_all_approved is distinct from true then
    raise exception 'VOY_PAGES_NOT_APPROVED_OR_INCOMPLETE';
  end if;
  select coalesce(jsonb_agg(to_jsonb(p) order by p.page_no,p.id),'[]'::jsonb)
    into v_expected_pages
    from jsonb_populate_recordset(null::magazine_manager.voy_pages,p_expected_pages) p;
  if v_actual_pages is distinct from v_expected_pages then
    raise exception 'VOY_PUBLISH_CONFLICT';
  end if;

  -- The trusted application must already have run canonical validateVoyPublishPages
  -- on these exact records (templates, links, media, blocks, facing pairs).
  -- Since the locks remain held through the transaction, the legacy writer
  -- cannot snapshot a different set of reviewed records. No retry/fallback to
  -- the unchecked writer is permitted by the proposed application cutover.
  return query
    select result.issue_id,result.revision,result.published_at,result.payload
    from magazine_manager.publish_voy_issue(p_organization_id,p_issue_id,p_wix_member_id) result;
end;
$function$;

-- Proposed ACL, NOT authorized or applied. Keep invoker semantics. Restrict
-- the new callable endpoint to the existing server role; do not add RLS bypass.
revoke all on function magazine_manager.publish_voy_issue_checked(uuid,text,text,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function magazine_manager.publish_voy_issue_checked(uuid,text,text,jsonb,jsonb)
  to service_role;

-- The inspected legacy function grants EXECUTE to anon/authenticated.
-- That is not proof of an exploitable write (table grants/RLS also matter).
-- Remove direct client execution only as part of the explicitly authorized
-- coordinated cutover after verifying all callers, grants and RLS.
revoke execute on function magazine_manager.publish_voy_issue(uuid,text,text)
  from public,anon,authenticated;

commit;
