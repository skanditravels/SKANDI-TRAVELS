-- SKANDI: canonical airline relation projection.
-- Scope: AIRLINE only. Airports have legacy-only LLA data requiring a separate reconciliation.
-- Existing relation table remains authoritative; no payload copying, grants, or table changes.
begin;
set local search_path = public, pg_catalog;
do $repair$
declare
  canonical_def text := pg_get_viewdef('public.inventory_canonical_entities_v'::regclass,true);
  public_def text := pg_get_viewdef('public.inventory_public_entities_v'::regclass,true);
  old_airline text := $old$COALESCE(l.payload -> 'inventoryRelations'::text, '[]'::jsonb) AS relations$old$;
  old_public text := 'e.relations,';
  new_airline text := $projection$
COALESCE((
  SELECT jsonb_agg(jsonb_build_object(
    'id',r.id,'relationType',r.relation_type,'sequenceNo',r.sequence_no,'active',r.active,
    'targetEntityId',r.target_entity_id,'targetRecordType',r.target_record_type,
    'targetRecordId',r.target_record_id,'targetPublicId',t.public_id,
    'targetType',t.entity_type,'targetCode',t.code,'targetName',t.name,'targetSlug',t.slug,
    'targetStatus',t.status,'targetActive',t.active,'targetCustomerVisible',t.customer_visible
  ) ORDER BY r.sequence_no,r.created_at,r.id)
  FROM public.inventory_entity_relations r
  JOIN LATERAL (
    SELECT m.public_id::text AS public_id,m.entity_type,m.code,m.name,m.slug,m.status,m.active,m.customer_visible
    FROM public.inventory_master_entities m
    WHERE r.target_entity_id=m.id
    UNION ALL
    SELECT coalesce(nullif(a."itemId",''),nullif(a.slug,''),nullif(a.iata,''),a."ID"::text),
      'AIRPORT',upper(coalesce(a.iata,'')),coalesce(a.title,a.iata,'Airport'),
      coalesce(nullif(a.slug,''),lower(trim(both '-' from regexp_replace(coalesce(a.title,a.iata,'airport'),'[^A-Za-z0-9]+','-','g')))),
      coalesce(nullif(upper(a.status),''),case when coalesce(a.published,false) then 'PUBLISHED' else 'DRAFT' end),
      coalesce(a.active,true),coalesce(a.customer_visible,a.published,false)
    FROM public.travel_info_airports a
    WHERE r.target_entity_id IS NULL AND r.target_record_type='AIRPORT' AND r.target_record_id=a."ID"::text
    UNION ALL
    SELECT coalesce(nullif(b."Record ID",''),nullif(b.slug,''),nullif(b."iataCode",''),b."ID"::text),
      'AIRLINE',upper(coalesce(b."iataCode",'')),coalesce(b."Title",b."iataCode",'Airline'),
      coalesce(nullif(b.slug,''),lower(trim(both '-' from regexp_replace(coalesce(b."Title",b."iataCode",'airline'),'[^A-Za-z0-9]+','-','g')))),
      coalesce(nullif(upper(b.status),''),'DRAFT'),coalesce(b.active,true),coalesce(b.customer_visible,false)
    FROM public.travel_info_airlines b
    WHERE r.target_entity_id IS NULL AND r.target_record_type='AIRLINE' AND r.target_record_id=b."ID"::text
  ) t ON true
  WHERE r.source_record_type='AIRLINE' AND r.source_record_id=l."ID"::text
    AND r.active AND nullif(btrim(r.relation_type),'') IS NOT NULL
),'[]'::jsonb) AS relations$projection$;
  new_public text := $projection$
CASE WHEN e.entity_type='AIRLINE' THEN COALESCE((
  SELECT jsonb_agg(x.rel - 'targetStatus' - 'targetActive' - 'targetCustomerVisible' ORDER BY x.ord)
  FROM jsonb_array_elements(e.relations) WITH ORDINALITY x(rel,ord)
  WHERE x.rel->>'targetStatus'='PUBLISHED'
    AND x.rel->'targetActive'='true'::jsonb
    AND x.rel->'targetCustomerVisible'='true'::jsonb
),'[]'::jsonb) ELSE e.relations END AS relations,$projection$;
begin
  -- Do not broaden access to the service-role-only inventory views.
  if has_table_privilege('anon','public.inventory_canonical_entities_v','SELECT')
    or has_table_privilege('authenticated','public.inventory_canonical_entities_v','SELECT')
    or has_table_privilege('anon','public.inventory_public_entities_v','SELECT')
    or has_table_privilege('authenticated','public.inventory_public_entities_v','SELECT') then
    raise exception 'Inventory view access differs from reviewed service-only baseline';
  end if;
  if position('targetCustomerVisible' in canonical_def)>0 and position('targetCustomerVisible' in public_def)>0 then
    return; -- already installed
  end if;
  if position('targetCustomerVisible' in canonical_def)>0 or position('targetCustomerVisible' in public_def)>0
     or (length(canonical_def)-length(replace(canonical_def,old_airline,'')))/length(old_airline)<>1
     or (length(public_def)-length(replace(public_def,old_public,'')))/length(old_public)<>1 then
    raise exception 'Inventory view definition changed; review before applying';
  end if;
  execute 'CREATE OR REPLACE VIEW public.inventory_canonical_entities_v AS '||replace(canonical_def,old_airline,new_airline);
  execute 'CREATE OR REPLACE VIEW public.inventory_public_entities_v AS '||replace(public_def,old_public,new_public);
  -- Fail closed on any visibility regression.
  if exists (
    select 1 from public.inventory_public_entities_v e
    cross join lateral jsonb_array_elements(e.relations) x(rel)
    left join public.inventory_canonical_entities_v t
      on t.id::text=coalesce(x.rel->>'targetEntityId',x.rel->>'targetRecordId')
      and t.entity_type=x.rel->>'targetType'
    where e.entity_type='AIRLINE'
      and (t.id is null or t.status is distinct from 'PUBLISHED' or t.active is distinct from true
           or t.customer_visible is distinct from true
           or x.rel ?| array['targetStatus','targetActive','targetCustomerVisible'])
  ) then raise exception 'Airline relation public visibility validation failed'; end if;
end
$repair$;
commit;
