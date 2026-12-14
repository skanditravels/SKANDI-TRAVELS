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
commit;
