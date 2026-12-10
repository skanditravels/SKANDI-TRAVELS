-- Catalog is the read authority on the existing canonical view; preserve its column types and grants.
lock table public.inventory_master_entities, public.inventory_catalog_entries in share row exclusive mode;
create temporary table inv_authority_public_before on commit drop as select id from public.inventory_public_entities_v;
create temporary table inv_authority_catalog_flags on commit drop as
select c.id,m.id entity_id,c.featured old_featured,m.featured saved_featured
from public.inventory_catalog_entries c join public.inventory_master_entities m on m.id=c.target_entity_id
where c.notes like 'Migrated existing legacy tier;%' and m.entity_type='HOTEL' and m.status='REVIEW' and not m.customer_visible
and m.featured and not c.featured and not m.homepage_featured;
-- Existing internal review flags are carried forward, not newly enabled.
update public.inventory_catalog_entries c set featured=f.saved_featured
from inv_authority_catalog_flags f where c.id=f.id;
insert into public.master_inventory_audit(event_type,domain,entity_table,entity_id,source,message,payload)
select 'INVENTORY_AUTHORITY_RECONCILIATION_20261210','INVENTORY','inventory_catalog_entries',id::text,'SYSTEM_MIGRATION',
'Preserved pre-existing featured flag on an unpublished review-stage hotel.',
jsonb_build_object('entityId',entity_id,'before',jsonb_build_object('featured',old_featured),'after',jsonb_build_object('featured',saved_featured))
from inv_authority_catalog_flags;
-- A BEFORE trigger may change a generated public_id when only code was updated.
drop trigger inventory_refresh_child_parent_copy on public.inventory_master_entities;
create trigger inventory_refresh_child_parent_copy after update on public.inventory_master_entities for each row
when (old.public_id is distinct from new.public_id) execute function public.inventory_refresh_child_parent_copy();

create or replace view public.inventory_canonical_entities_v as
with b as (
SELECT e.id,
    e.public_id,
    e.entity_type,
    e.code,
    e.name,
    e.slug,
    e.status,
    e.active,
    e.customer_visible,
    e.staff_visible,
    e.altea_visible,
    e.searchable,
    e.collection_type,
    e.partner_tier,
    e.search_priority,
    e.search_keywords,
    e.featured,
    e.homepage_featured,
    e.sort_priority,
    e.parent_entity_id,
    e.supplier_entity_id,
    e.source,
    e.source_reference,
    e.details,
    e.commercial,
    e.operations,
    e.seo,
    e.publication,
    e.payload,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('language', l.language, 'title', l.title, 'eyebrow', l.eyebrow, 'shortDescription', l.short_description, 'fullDescription', l.full_description, 'highlights', l.highlights, 'included', l.included, 'notIncluded', l.not_included, 'importantInformation', l.important_information, 'seoTitle', l.seo_title, 'seoDescription', l.seo_description, 'content', l.content) ORDER BY l.language) AS jsonb_agg
           FROM inventory_localized_content l
          WHERE l.entity_id = e.id), '[]'::jsonb) AS localized,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', m.id, 'url', m.url, 'altText', m.alt_text, 'caption', m.caption, 'credit', m.credit, 'language', m.language, 'sortOrder', m.sort_order, 'role', m.role, 'isPrimary', m.is_primary, 'isHero', m.is_hero, 'isCard', m.is_card, 'isMobile', m.is_mobile, 'storageBucket', m.storage_bucket, 'storagePath', m.storage_path, 'mimeType', m.mime_type, 'fileSizeBytes', m.file_size_bytes, 'width', m.width_px, 'height', m.height_px, 'focalX', m.focal_x, 'focalY', m.focal_y, 'sourceKind', m.source_kind) ORDER BY m.sort_order, m.created_at) AS jsonb_agg
           FROM inventory_media_assets m
          WHERE m.entity_id = e.id AND m.active = true), '[]'::jsonb) AS media,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('relationType', r.relation_type, 'sequenceNo', r.sequence_no, 'targetEntityId', t.id, 'targetPublicId', t.public_id, 'targetType', t.entity_type, 'targetCode', t.code, 'targetName', t.name, 'targetSlug', t.slug) ORDER BY r.sequence_no, r.created_at) AS jsonb_agg
           FROM inventory_entity_relations r
             JOIN inventory_master_entities t ON t.id = r.target_entity_id
          WHERE r.source_entity_id = e.id AND r.active = true), '[]'::jsonb) AS relations,
    e.created_at,
    e.updated_at,
    'inventory_master_entities'::text AS source_table
   FROM inventory_master_entities e
UNION ALL
 SELECT a."ID" AS id,
    COALESCE(NULLIF(a."itemId", ''::text), NULLIF(a.slug, ''::text), NULLIF(a.iata, ''::text), a."ID"::text) AS public_id,
    'AIRPORT'::text AS entity_type,
    upper(COALESCE(a.iata, ''::text)) AS code,
    COALESCE(a.title, a.iata, 'Airport'::text) AS name,
    COALESCE(NULLIF(a.slug, ''::text), lower(TRIM(BOTH '-'::text FROM regexp_replace(COALESCE(a.title, a.iata, 'airport'::text), '[^A-Za-z0-9]+'::text, '-'::text, 'g'::text)))) AS slug,
    COALESCE(NULLIF(upper(a.status), ''::text),
        CASE
            WHEN COALESCE(a.published, false) THEN 'PUBLISHED'::text
            ELSE 'DRAFT'::text
        END) AS status,
    COALESCE(a.active, true) AS active,
    COALESCE(a.customer_visible, a.published, false) AS customer_visible,
    COALESCE(a.staff_visible, true) AS staff_visible,
    COALESCE(a.altea_visible, true) AS altea_visible,
    false AS searchable,
    'NONE'::text AS collection_type,
    NULL::text AS partner_tier,
    COALESCE(a.sort_order::numeric, a."sortOrder", 100::numeric)::integer AS search_priority,
    array_remove(ARRAY[upper(a.iata), a.title, a."locationCity", a.country], NULL::text) AS search_keywords,
    COALESCE(a.featured, false) AS featured,
    COALESCE(a.homepage_featured, false) AS homepage_featured,
    COALESCE(a.sort_order::numeric, a."sortOrder", 100::numeric)::integer AS sort_priority,
    NULL::uuid AS parent_entity_id,
    NULL::uuid AS supplier_entity_id,
    COALESCE(NULLIF(a.source, ''::text), 'SKANDI'::text) AS source,
    a.source_reference,
    COALESCE(a.inventory_details, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('iata', upper(a.iata), 'icao', upper(a.icao), 'city', a."locationCity", 'country', a.country, 'timezone', a.timezone, 'latitude', a.latitude, 'longitude', a.longitude, 'distanceToCityCenterKm', a."distanceToCityCenterKm", 'website', a.website, 'contactUrl', a."contactUrl", 'overview', COALESCE(a.summary, a.body), 'logoUrl', a."logoUrl", 'logoIconUrl', a."logoIconUrl", 'logoAltText', a."logoAltText", 'heroImageUrl', a."heroImageUrl")) AS details,
    COALESCE(a.commercial, '{}'::jsonb) AS commercial,
    COALESCE(a.operations, '{}'::jsonb) AS operations,
    COALESCE(a.seo, '{}'::jsonb) AS seo,
    COALESCE(a.publication, '{}'::jsonb) AS publication,
    COALESCE(a.payload, '{}'::jsonb) AS payload,
    COALESCE(a.localized_content, '[]'::jsonb) AS localized,
    COALESCE(a.media_assets, '[]'::jsonb) AS media,
    COALESCE(a.payload -> 'inventoryRelations'::text, '[]'::jsonb) AS relations,
    a.created_at,
    a.updated_at,
    'travel_info_airports'::text AS source_table
   FROM travel_info_airports a
UNION ALL
 SELECT l."ID"::uuid AS id,
    COALESCE(NULLIF(l."Record ID", ''::text), NULLIF(l.slug, ''::text), NULLIF(l."iataCode", ''::text), l."ID") AS public_id,
    'AIRLINE'::text AS entity_type,
    upper(COALESCE(l."iataCode", ''::text)) AS code,
    COALESCE(l."Title", l."iataCode", 'Airline'::text) AS name,
    COALESCE(NULLIF(l.slug, ''::text), lower(TRIM(BOTH '-'::text FROM regexp_replace(COALESCE(l."Title", l."iataCode", 'airline'::text), '[^A-Za-z0-9]+'::text, '-'::text, 'g'::text)))) AS slug,
    COALESCE(NULLIF(upper(l.status), ''::text), 'DRAFT'::text) AS status,
    COALESCE(l.active, true) AS active,
    COALESCE(l.customer_visible, false) AS customer_visible,
    COALESCE(l.staff_visible, true) AS staff_visible,
    COALESCE(l.altea_visible, true) AS altea_visible,
    COALESCE(l.searchable, false) AS searchable,
    COALESCE(l.collection_type, 'NONE'::text) AS collection_type,
    l.partner_tier,
    COALESCE(l.search_priority, 100) AS search_priority,
    COALESCE(l.search_keywords, '{}'::text[]) AS search_keywords,
    COALESCE(l.featured, false) AS featured,
    COALESCE(l.homepage_featured, false) AS homepage_featured,
    COALESCE(l.sort_order, 100::numeric)::integer AS sort_priority,
    NULL::uuid AS parent_entity_id,
    NULL::uuid AS supplier_entity_id,
    COALESCE(NULLIF(l.source, ''::text), 'SKANDI'::text) AS source,
    l.source_reference,
    COALESCE(l.inventory_details, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('iata', upper(l."iataCode"), 'icao', upper(l."icaoCode"), 'shortName', l."shortName", 'alliance', l.alliance, 'brandGroup', l."brandGroup", 'country', l."locationCountry", 'city', l."locationCity", 'website', l.website, 'summary', l.summary, 'logoUrl', l."logoFile", 'logoIconUrl', l."logoIcon", 'logoAltText', l."logoAltText", 'heroImageUrl', l."heroAircraftUrl", 'partnerStatus', l.inventory_details ->> 'partnerStatus'::text)) AS details,
    COALESCE(l.commercial, '{}'::jsonb) AS commercial,
    COALESCE(l.operations, '{}'::jsonb) AS operations,
    COALESCE(l.seo, '{}'::jsonb) AS seo,
    COALESCE(l.publication, '{}'::jsonb) AS publication,
    COALESCE(l.payload, '{}'::jsonb) AS payload,
    COALESCE(l.localized_content, '[]'::jsonb) AS localized,
    COALESCE(l.media_assets, '[]'::jsonb) AS media,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', r.id, 'relationType', r.relation_type, 'sequenceNo', r.sequence_no, 'active', r.active, 'targetEntityId', r.target_entity_id, 'targetRecordType', r.target_record_type, 'targetRecordId', r.target_record_id, 'targetPublicId', t.public_id, 'targetType', t.entity_type, 'targetCode', t.code, 'targetName', t.name, 'targetSlug', t.slug, 'targetStatus', t.status, 'targetActive', t.active, 'targetCustomerVisible', t.customer_visible) ORDER BY r.sequence_no, r.created_at, r.id) AS jsonb_agg
           FROM inventory_entity_relations r
             JOIN LATERAL ( SELECT m.public_id,
                    m.entity_type,
                    m.code,
                    m.name,
                    m.slug,
                    m.status,
                    m.active,
                    m.customer_visible
                   FROM inventory_master_entities m
                  WHERE r.target_entity_id = m.id
                UNION ALL
                 SELECT COALESCE(NULLIF(a."itemId", ''::text), NULLIF(a.slug, ''::text), NULLIF(a.iata, ''::text), a."ID"::text) AS "coalesce",
                    'AIRPORT'::text,
                    upper(COALESCE(a.iata, ''::text)) AS upper,
                    COALESCE(a.title, a.iata, 'Airport'::text) AS "coalesce",
                    COALESCE(NULLIF(a.slug, ''::text), lower(TRIM(BOTH '-'::text FROM regexp_replace(COALESCE(a.title, a.iata, 'airport'::text), '[^A-Za-z0-9]+'::text, '-'::text, 'g'::text)))) AS "coalesce",
                    COALESCE(NULLIF(upper(a.status), ''::text),
                        CASE
                            WHEN COALESCE(a.published, false) THEN 'PUBLISHED'::text
                            ELSE 'DRAFT'::text
                        END) AS "coalesce",
                    COALESCE(a.active, true) AS "coalesce",
                    COALESCE(a.customer_visible, a.published, false) AS "coalesce"
                   FROM travel_info_airports a
                  WHERE r.target_entity_id IS NULL AND r.target_record_type = 'AIRPORT'::text AND r.target_record_id = a."ID"::text
                UNION ALL
                 SELECT COALESCE(NULLIF(b."Record ID", ''::text), NULLIF(b.slug, ''::text), NULLIF(b."iataCode", ''::text), b."ID") AS "coalesce",
                    'AIRLINE'::text,
                    upper(COALESCE(b."iataCode", ''::text)) AS upper,
                    COALESCE(b."Title", b."iataCode", 'Airline'::text) AS "coalesce",
                    COALESCE(NULLIF(b.slug, ''::text), lower(TRIM(BOTH '-'::text FROM regexp_replace(COALESCE(b."Title", b."iataCode", 'airline'::text), '[^A-Za-z0-9]+'::text, '-'::text, 'g'::text)))) AS "coalesce",
                    COALESCE(NULLIF(upper(b.status), ''::text), 'DRAFT'::text) AS "coalesce",
                    COALESCE(b.active, true) AS "coalesce",
                    COALESCE(b.customer_visible, false) AS "coalesce"
                   FROM travel_info_airlines b
                  WHERE r.target_entity_id IS NULL AND r.target_record_type = 'AIRLINE'::text AND r.target_record_id = b."ID") t ON true
          WHERE r.source_record_type = 'AIRLINE'::text AND r.source_record_id = l."ID" AND r.active AND NULLIF(btrim(r.relation_type), ''::text) IS NOT NULL), '[]'::jsonb) AS relations,
    l."Created Date" AS created_at,
    l.updated_at,
    'travel_info_airlines'::text AS source_table
   FROM travel_info_airlines l
)
select
b.id,
b.public_id,
b.entity_type,
b.code,
b.name,
b.slug,
b.status,
b.active,
b.customer_visible,
b.staff_visible,
b.altea_visible,
coalesce(c.searchable,false) as searchable,
coalesce(c.catalog_type,'NONE'::text) as collection_type,
c.partner_tier as partner_tier,
public.skandi_inventory_auto_priority(c.catalog_type,c.partner_tier,coalesce(c.featured,b.featured)) as search_priority,
coalesce(c.search_keywords,'{}'::text[]) as search_keywords,
case when c.id is not null then c.featured or c.homepage_featured else b.featured end as featured,
case when c.id is not null then c.homepage_featured else b.homepage_featured end as homepage_featured,
b.sort_priority,
b.parent_entity_id,
b.supplier_entity_id,
b.source,
b.source_reference,
b.details,
b.commercial,
b.operations,
b.seo,
b.publication,
b.payload,
b.localized,
b.media,
b.relations,
b.created_at,
b.updated_at,
b.source_table
from b
left join lateral (
 select x.id,x.catalog_type,x.partner_tier,x.searchable,x.search_keywords,x.featured,x.homepage_featured
 from public.inventory_catalog_entries x
 where x.active and (x.valid_from is null or x.valid_from<=current_date) and (x.valid_to is null or x.valid_to>=current_date)
 and (x.target_entity_id=b.id or (x.target_entity_id is null and x.target_record_type=b.entity_type and x.target_record_id=b.id::text))
 order by x.updated_at desc,x.id
 limit 1
) c on true;

do $$
begin
 if exists((select id from inv_authority_public_before except select id from public.inventory_public_entities_v)
 union all (select id from public.inventory_public_entities_v except select id from inv_authority_public_before)) then
  raise exception 'Published inventory record identity set changed'; end if;
 if exists(select 1 from public.inventory_catalog_entries c join public.inventory_master_entities m on m.id=c.target_entity_id
 join public.inventory_canonical_entities_v v on v.id=m.id
 where c.active and c.catalog_type='SKANDI_COLLECTION' and (c.valid_from is null or c.valid_from<=current_date) and (c.valid_to is null or c.valid_to>=current_date)
 and (v.collection_type is distinct from c.catalog_type or v.partner_tier is distinct from c.partner_tier or v.searchable is distinct from c.searchable)) then
  raise exception 'Canonical view does not resolve catalog ownership'; end if;
end $$;
