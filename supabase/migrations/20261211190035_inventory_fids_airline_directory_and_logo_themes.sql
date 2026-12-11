create table public.inventory_fids_airlines (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check (code ~ '^FIDS-[A-Z0-9]{2}$'),
 iata_code text not null unique check (iata_code ~ '^[A-Z0-9]{2}$'),
 icao_code text check (icao_code is null or icao_code ~ '^[A-Z]{3}$'),
 airline_name text not null check (length(airline_name) between 1 and 300),
 source text not null default 'DUFFEL' check (source='DUFFEL'),
 source_reference text not null unique,
 supplier_logo_url text check (supplier_logo_url is null or supplier_logo_url ~ '^https://[^[:space:]]+$'),
 logo_light_asset_id uuid references public.platform_assets(id) on delete restrict,
 logo_dark_asset_id uuid references public.platform_assets(id) on delete restrict,
 fids_logo_asset_id uuid references public.platform_assets(id) on delete restrict,
 active boolean not null default true,
 synced_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (code='FIDS-' || iata_code)
);
alter table public.inventory_fids_airlines enable row level security;
revoke all on table public.inventory_fids_airlines from public, anon, authenticated;
grant select, insert, update on table public.inventory_fids_airlines to service_role;
alter table public.inventory_media_assets drop constraint inventory_media_role_chk;
alter table public.inventory_media_assets add constraint inventory_media_role_chk check (role in ('PRIMARY','HERO','CARD','MOBILE','GALLERY','OG','LOGO','MAP','ROOM','THUMBNAIL','LOGO_LIGHT','LOGO_DARK'));
comment on table public.inventory_fids_airlines is 'FIDS-only supplier airline identity; server-side only. Main travel inventory takes precedence. No commercial or customer guide records.';
comment on column public.inventory_media_assets.role is 'LOGO_LIGHT is artwork for light backgrounds; LOGO_DARK for dark backgrounds. Existing LOGO remains the neutral fallback.';
