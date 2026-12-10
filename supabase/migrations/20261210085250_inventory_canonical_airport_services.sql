-- Promote nonempty legacy guidance only when its canonical field has never been set.
-- The old values, airport IDs, terminal records, and publication state are retained.
update public.travel_info_airports as airport
set inventory_details = airport.inventory_details || (
  select jsonb_object_agg(alias.canonical_key, airport.inventory_details -> alias.legacy_key)
  from (values ('wifi','wifiInfo'), ('accessibility','accessibilityInfo')) as alias(canonical_key,legacy_key)
  where not (airport.inventory_details ? alias.canonical_key)
    and jsonb_typeof(airport.inventory_details -> alias.legacy_key) = 'string'
    and nullif(btrim(airport.inventory_details ->> alias.legacy_key),'') is not null
)
where jsonb_typeof(airport.inventory_details) = 'object'
  and exists (
    select 1
    from (values ('wifi','wifiInfo'), ('accessibility','accessibilityInfo')) as alias(canonical_key,legacy_key)
    where not (airport.inventory_details ? alias.canonical_key)
      and jsonb_typeof(airport.inventory_details -> alias.legacy_key) = 'string'
      and nullif(btrim(airport.inventory_details ->> alias.legacy_key),'') is not null
  );
