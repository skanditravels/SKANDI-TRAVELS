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
returns boolean language plpgsql security invoker set search_path='' as $
declare
  challenge public.career_applicant_access_codes%rowtype;
  attempts int;
  max_attempts int;
  expires_at timestamptz;
begin
  if p_expected_hash is null or p_expected_hash !~ '^[0-9a-f]{64}
 then return false; end if;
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
end
$;
revoke all on function public.consume_career_applicant_code(uuid,text) from public, anon, authenticated;
grant execute on function public.consume_career_applicant_code(uuid,text) to service_role;
commit;
