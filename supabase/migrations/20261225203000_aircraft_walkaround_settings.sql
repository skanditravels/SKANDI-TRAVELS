-- Additive only. Existing scene links, policies and grants remain unchanged.
begin;
alter table public.travel_info_aircraft_hotspots
  add column walkaround_settings jsonb
  check (walkaround_settings is null or (jsonb_typeof(walkaround_settings) = 'object' and pg_column_size(walkaround_settings) <= 4096));
alter table public.travel_info_aircraft_scene_hotspots
  add column walkaround_settings jsonb
  check (walkaround_settings is null or (jsonb_typeof(walkaround_settings) = 'object' and pg_column_size(walkaround_settings) <= 4096));
commit;
