-- Additive. Apply through the existing database release process.
begin;
alter table public.platform_assets add column if not exists studio_metadata jsonb;
create table if not exists public.platform_asset_preferences (
  owner_id uuid primary key,
  revision uuid not null,
  favorites uuid[] not null default '{}',
  searches jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  constraint asset_preference_bounds check (cardinality(favorites)<=500 and
    jsonb_typeof(searches)='array' and jsonb_array_length(searches)<=30)
);
alter table public.platform_asset_preferences enable row level security;
revoke all on public.platform_asset_preferences from public, anon, authenticated;
grant select,insert,update on public.platform_asset_preferences to service_role;
commit;
