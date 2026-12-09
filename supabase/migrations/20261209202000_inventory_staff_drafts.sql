begin;

create table public.inventory_staff_drafts (
  agent_user_id uuid not null,
  entity_type text not null,
  record_id text not null,
  bundle_revision text not null check (bundle_revision ~ '^[a-f0-9]{64}$'),
  draft_revision uuid not null default gen_random_uuid(),
  changes jsonb not null check (jsonb_typeof(changes) = 'object' and octet_length(changes::text) <= 350000),
  expires_at timestamptz not null,
  primary key (agent_user_id, entity_type, record_id)
);

alter table public.inventory_staff_drafts enable row level security;
revoke all on public.inventory_staff_drafts from public, anon, authenticated;
grant select on public.inventory_staff_drafts to service_role;

create index inventory_staff_drafts_expiry_idx on public.inventory_staff_drafts (expires_at);

-- Invoked only after the Inventory Control backend resolves the staff actor.
-- A revision compare prevents multiple sessions from overwriting one draft.
create function public.inventory_write_staff_draft(
  p_agent uuid, p_type text, p_record_id text, p_bundle_revision text,
  p_expected_draft uuid, p_changes jsonb
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_next uuid;
  v_now timestamptz := clock_timestamp();
begin
  delete from public.inventory_staff_drafts where expires_at <= v_now;
  if p_changes is null then
    delete from public.inventory_staff_drafts
      where agent_user_id=p_agent and entity_type=p_type and record_id=p_record_id
        and draft_revision=p_expected_draft
      returning draft_revision into v_next;
  elsif p_expected_draft is null then
    insert into public.inventory_staff_drafts (agent_user_id,entity_type,record_id,bundle_revision,changes,expires_at)
      values (p_agent,p_type,p_record_id,p_bundle_revision,p_changes,v_now + interval '7 days')
      on conflict (agent_user_id,entity_type,record_id) do nothing
      returning draft_revision into v_next;
  else
    update public.inventory_staff_drafts
      set bundle_revision=p_bundle_revision,changes=p_changes,draft_revision=gen_random_uuid(),expires_at=v_now + interval '7 days'
      where agent_user_id=p_agent and entity_type=p_type and record_id=p_record_id
        and draft_revision=p_expected_draft
      returning draft_revision into v_next;
  end if;
  if v_next is null then
    raise exception 'INVENTORY_DRAFT_CHANGED' using errcode='40001';
  end if;
  return v_next;
end;
$$;

revoke all on function public.inventory_write_staff_draft(uuid,text,text,text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.inventory_write_staff_draft(uuid,text,text,text,uuid,jsonb) to service_role;

commit;
