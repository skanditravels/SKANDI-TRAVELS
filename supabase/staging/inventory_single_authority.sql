-- Inventory authority convergence: existing identity, publication, sales and reservations remain unchanged.
-- Apply atomically. All original changed values are preserved in master_inventory_audit.
lock table public.inventory_master_entities, public.inventory_localized_content, public.inventory_catalog_entries, public.travel_info_airports in share row exclusive mode;

create temporary table inv_authority_master_before on commit drop as
select id,to_jsonb(m) row_data from public.inventory_master_entities m;
create temporary table inv_authority_local_before on commit drop as
select id,entity_id,to_jsonb(l) row_data from public.inventory_localized_content l where language='EN';
create temporary table inv_authority_airport_before on commit drop as
select "ID" id,to_jsonb(a) row_data from public.travel_info_airports a;
create temporary table inv_authority_catalog_new on commit drop as
select m.id,m.code,case upper(m.details->>'skandiTier') when 'SIGNATURE COLLECTION' then 'SIGNATURE' else upper(m.details->>'skandiTier') end tier
from public.inventory_master_entities m
where m.entity_type='HOTEL' and upper(coalesce(m.details->>'skandiTier','')) in ('SELECT','SIGNATURE','SIGNATURE COLLECTION','EXCELSIOR')
and not exists(select 1 from public.inventory_catalog_entries c where c.target_entity_id=m.id and c.catalog_type='SKANDI_COLLECTION');

-- Never reopen an intentionally inactive catalog entry. New classification carries no sales/search/feature grants.
insert into public.inventory_catalog_entries(target_entity_id,target_record_type,target_record_id,target_code,catalog_type,partner_tier,searchable,featured,homepage_featured,search_keywords,market_codes,sales_channels,active,notes)
select id,'HOTEL',id::text,code,'SKANDI_COLLECTION',tier,false,false,false,'{}','{}','{}',true,'Migrated existing legacy tier; no search, feature, market or sales-channel activation.'
from inv_authority_catalog_new;

-- English SEO is the editable authority; retain existing master-only SEO where English was absent.
insert into public.inventory_localized_content(entity_id,language,seo_title,seo_description)
select m.id,'EN',nullif(m.seo->>'title',''),nullif(m.seo->>'description','')
from public.inventory_master_entities m
where (nullif(m.seo->>'title','') is not null or nullif(m.seo->>'description','') is not null)
and not exists(select 1 from public.inventory_localized_content l where l.entity_id=m.id and l.language='EN');
update public.inventory_localized_content l
set seo_title=coalesce(nullif(btrim(l.seo_title),''),nullif(m.seo->>'title','')),
seo_description=coalesce(nullif(btrim(l.seo_description),''),nullif(m.seo->>'description','')),updated_at=now()
from public.inventory_master_entities m where l.entity_id=m.id and l.language='EN'
and ((nullif(btrim(l.seo_title),'') is null and nullif(m.seo->>'title','') is not null)
or (nullif(btrim(l.seo_description),'') is null and nullif(m.seo->>'description','') is not null));

-- Canonical keys are selected only from existing values. Distinct nonempty aliases require manual review.
update public.travel_info_airports a set inventory_details =
  (coalesce(a.inventory_details,'{}'::jsonb)
  || case when not (a.inventory_details ? 'wifi') and nullif(btrim(a.inventory_details->>'wifiInfo'),'') is not null then jsonb_build_object('wifi',a.inventory_details->'wifiInfo') else '{}'::jsonb end
  || case when not (a.inventory_details ? 'accessibility') and nullif(btrim(a.inventory_details->>'accessibilityInfo'),'') is not null then jsonb_build_object('accessibility',a.inventory_details->'accessibilityInfo') else '{}'::jsonb end)
  - case when not (a.inventory_details ? 'wifi') or nullif(btrim(a.inventory_details->>'wifiInfo'),'') is null or a.inventory_details->'wifi'=a.inventory_details->'wifiInfo' then 'wifiInfo' else '__no_alias_removed__' end
  - case when not (a.inventory_details ? 'accessibility') or nullif(btrim(a.inventory_details->>'accessibilityInfo'),'') is null or a.inventory_details->'accessibility'=a.inventory_details->'accessibilityInfo' then 'accessibilityInfo' else '__no_alias_removed__' end
where (a.inventory_details ? 'wifiInfo' or a.inventory_details ? 'accessibilityInfo')
  and (a.inventory_details ? 'wifi' or a.inventory_details ? 'accessibility' or nullif(btrim(a.inventory_details->>'wifiInfo'),'') is not null or nullif(btrim(a.inventory_details->>'accessibilityInfo'),'') is not null);

-- Make the relationship authoritative; parent public IDs are compatibility outputs.
update public.inventory_master_entities m set details=jsonb_set(m.details,'{parentPublicId}',to_jsonb(p.public_id),true)
from public.inventory_master_entities p where p.id=m.parent_entity_id
and m.details->>'parentPublicId' is distinct from p.public_id;

update public.inventory_master_entities m set seo=m.seo || jsonb_strip_nulls(jsonb_build_object('title',nullif(l.seo_title,''),'description',nullif(l.seo_description,'')))
from public.inventory_localized_content l where l.entity_id=m.id and l.language='EN'
and ((nullif(l.seo_title,'') is not null and m.seo->>'title' is distinct from l.seo_title)
or (nullif(l.seo_description,'') is not null and m.seo->>'description' is distinct from l.seo_description));

-- On every master write, regenerate compatibility copies from the actual owners.
create or replace function public.inventory_derive_authority_copies() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare parent_public text; tier text; en_title text; en_description text;
begin
  if new.parent_entity_id is not null then
    select public_id into parent_public from public.inventory_master_entities where id=new.parent_entity_id;
    if parent_public is not null then new.details:=jsonb_set(coalesce(new.details,'{}'::jsonb),'{parentPublicId}',to_jsonb(parent_public),true); end if;
  elsif tg_op='UPDATE' then
    if old.parent_entity_id is not null then new.details:=coalesce(new.details,'{}'::jsonb)-'parentPublicId'; end if;
  end if;
  select partner_tier into tier from public.inventory_catalog_entries where target_entity_id=new.id and catalog_type='SKANDI_COLLECTION' and active;
  if tier is not null or upper(coalesce(new.details->>'skandiTier','')) in ('SELECT','SIGNATURE','SIGNATURE COLLECTION','EXCELSIOR') then
    new.details:=jsonb_set(coalesce(new.details,'{}'::jsonb),'{skandiTier}',to_jsonb(coalesce(tier,'')),true);
  end if;
  select nullif(seo_title,''),nullif(seo_description,'') into en_title,en_description from public.inventory_localized_content where entity_id=new.id and language='EN';
  if en_title is not null then new.seo:=jsonb_set(coalesce(new.seo,'{}'::jsonb),'{title}',to_jsonb(en_title),true); end if;
  if en_description is not null then new.seo:=jsonb_set(coalesce(new.seo,'{}'::jsonb),'{description}',to_jsonb(en_description),true); end if;
  return new;
end $$;
revoke all on function public.inventory_derive_authority_copies() from public,anon,authenticated;
create trigger zz_inventory_derive_authority_copies before insert or update on public.inventory_master_entities for each row execute function public.inventory_derive_authority_copies();

create or replace function public.inventory_refresh_child_parent_copy() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
  update public.inventory_master_entities set details=jsonb_set(details,'{parentPublicId}',to_jsonb(new.public_id),true)
  where parent_entity_id=new.id and details->>'parentPublicId' is distinct from new.public_id;
  return new;
end $$;
revoke all on function public.inventory_refresh_child_parent_copy() from public,anon,authenticated;
create trigger inventory_refresh_child_parent_copy after update of public_id on public.inventory_master_entities for each row when (old.public_id is distinct from new.public_id) execute function public.inventory_refresh_child_parent_copy();

-- The bundle transaction can write the master before its children. Refresh compatibility after the true owner is written.
create or replace function public.inventory_refresh_catalog_tier_copy() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare targets uuid[]; target uuid; tier text;
begin
  if tg_op='INSERT' then targets:=array[new.target_entity_id];
  elsif tg_op='DELETE' then targets:=array[old.target_entity_id];
  else targets:=array[old.target_entity_id,new.target_entity_id]; end if;
  for target in select distinct x from unnest(targets) x where x is not null loop
    select partner_tier into tier from public.inventory_catalog_entries where target_entity_id=target and catalog_type='SKANDI_COLLECTION' and active;
    update public.inventory_master_entities set details=jsonb_set(details,'{skandiTier}',to_jsonb(coalesce(tier,'')),true)
    where id=target and (tier is not null or upper(coalesce(details->>'skandiTier','')) in ('SELECT','SIGNATURE','SIGNATURE COLLECTION','EXCELSIOR'))
      and details->>'skandiTier' is distinct from coalesce(tier,'');
  end loop;
  if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function public.inventory_refresh_catalog_tier_copy() from public,anon,authenticated;
create trigger inventory_refresh_catalog_tier_copy after insert or update or delete on public.inventory_catalog_entries for each row execute function public.inventory_refresh_catalog_tier_copy();

create or replace function public.inventory_refresh_english_seo_copy() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare targets uuid[]; target uuid; en_title text; en_description text; patch jsonb;
begin
  if tg_op='INSERT' then if new.language<>'EN' then return new; end if; targets:=array[new.entity_id];
  elsif tg_op='DELETE' then if old.language<>'EN' then return old; end if; targets:=array[old.entity_id];
  else if old.language<>'EN' and new.language<>'EN' then return new; end if; targets:=array[old.entity_id,new.entity_id]; end if;
  for target in select distinct x from unnest(targets) x where x is not null loop
    select nullif(seo_title,''),nullif(seo_description,'') into en_title,en_description from public.inventory_localized_content where entity_id=target and language='EN';
    patch:=jsonb_strip_nulls(jsonb_build_object('title',en_title,'description',en_description));
    update public.inventory_master_entities set seo=(seo-'title'-'description')||patch
    where id=target and ((en_title is not null and seo->>'title' is distinct from en_title)
      or (en_description is not null and seo->>'description' is distinct from en_description)
      or (en_title is null and tg_op='UPDATE' and old.language='EN' and old.seo_title is not null)
      or (en_description is null and tg_op='UPDATE' and old.language='EN' and old.seo_description is not null));
  end loop;
  if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function public.inventory_refresh_english_seo_copy() from public,anon,authenticated;
create trigger inventory_refresh_english_seo_copy after insert or update or delete on public.inventory_localized_content for each row execute function public.inventory_refresh_english_seo_copy();

-- Clear safe legacy airport aliases on future writes without dropping conflicting evidence.
create or replace function public.inventory_airport_service_authority() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare key text; alias text; d jsonb:=coalesce(new.inventory_details,'{}'::jsonb);
begin
  for key,alias in select * from (values ('wifi','wifiInfo'),('accessibility','accessibilityInfo')) p(k,a) loop
    if d ? alias then
      if not (d ? key) and nullif(btrim(d->>alias),'') is not null then d:=jsonb_set(d,array[key],d->alias,true); end if;
      if not (d ? key) or nullif(btrim(d->>alias),'') is null or d->key=d->alias then d:=d-alias;
      elsif tg_op='UPDATE' and old.inventory_details->alias is not distinct from d->alias and old.inventory_details->key is distinct from d->key then
        -- Canonical edit supersedes an unchanged old alias only if previously identical.
        if old.inventory_details->key=old.inventory_details->alias then d:=d-alias; end if;
      end if;
    end if;
  end loop;
  new.inventory_details:=d; return new;
end $$;
revoke all on function public.inventory_airport_service_authority() from public,anon,authenticated;
create trigger z_inventory_airport_service_authority before insert or update on public.travel_info_airports for each row execute function public.inventory_airport_service_authority();

-- Assert that protected fields were not changed by existing normalization triggers.
do $$
begin
 if exists(select 1 from inv_authority_master_before b join public.inventory_master_entities m on m.id=b.id where
   (b.row_data - 'details' - 'seo' - 'updated_at' - 'payload' - 'commercial') is distinct from
   (to_jsonb(m) - 'details' - 'seo' - 'updated_at' - 'payload' - 'commercial')
   or ((b.row_data->'details') - 'parentPublicId') is distinct from (m.details - 'parentPublicId')
   or ((b.row_data->'seo') - 'title' - 'description') is distinct from (m.seo - 'title' - 'description')
   or b.row_data->'commercial' is distinct from m.commercial
   or b.row_data->'payload' is distinct from m.payload) then
   raise exception 'Authority migration changed unrelated master fields'; end if;
 if exists(select 1 from inv_authority_airport_before b join public.travel_info_airports a on a."ID"=b.id where
  (b.row_data-'inventory_details'-'updated_at') is distinct from (to_jsonb(a)-'inventory_details'-'updated_at')
  or ((b.row_data->'inventory_details')-'wifi'-'wifiInfo'-'accessibility'-'accessibilityInfo') is distinct from (a.inventory_details-'wifi'-'wifiInfo'-'accessibility'-'accessibilityInfo')) then
  raise exception 'Authority migration changed unrelated airport fields'; end if;
 if exists(select 1 from public.inventory_master_entities m join public.inventory_master_entities p on p.id=m.parent_entity_id where m.details->>'parentPublicId' is distinct from p.public_id) then raise exception 'Parent copy reconciliation incomplete'; end if;
 if exists(select 1 from public.inventory_localized_content l join public.inventory_master_entities m on m.id=l.entity_id where l.language='EN' and ((nullif(l.seo_title,'') is not null and l.seo_title is distinct from m.seo->>'title') or (nullif(l.seo_description,'') is not null and l.seo_description is distinct from m.seo->>'description'))) then raise exception 'SEO reconciliation incomplete'; end if;
end $$;

insert into public.master_inventory_audit(event_type,domain,entity_table,entity_id,source,message,payload)
select 'INVENTORY_AUTHORITY_RECONCILIATION_20261210','INVENTORY','inventory_master_entities',m.id::text,'SYSTEM_MIGRATION','Derived parent reference and English SEO reconciled.',
jsonb_build_object('before',jsonb_build_object('parentPublicId',b.row_data#>'{details,parentPublicId}','seo',b.row_data->'seo'),'after',jsonb_build_object('parentPublicId',m.details->'parentPublicId','seo',m.seo))
from inv_authority_master_before b join public.inventory_master_entities m on m.id=b.id
where b.row_data#>'{details,parentPublicId}' is distinct from m.details->'parentPublicId' or b.row_data->'seo' is distinct from m.seo;
insert into public.master_inventory_audit(event_type,domain,entity_table,entity_id,source,message,payload)
select 'INVENTORY_AUTHORITY_RECONCILIATION_20261210','INVENTORY','inventory_catalog_entries',c.id::text,'SYSTEM_MIGRATION','Existing hotel tier migrated; no search, feature, market or sales channel activated.',
jsonb_build_object('entityId',n.id,'before',jsonb_build_object('legacyTier',n.tier),'after',jsonb_build_object('catalogType',c.catalog_type,'tier',c.partner_tier,'searchable',c.searchable,'active',c.active))
from inv_authority_catalog_new n join public.inventory_catalog_entries c on c.target_entity_id=n.id and c.catalog_type='SKANDI_COLLECTION';
insert into public.master_inventory_audit(event_type,domain,entity_table,entity_id,source,message,payload)
select 'INVENTORY_AUTHORITY_RECONCILIATION_20261210','INVENTORY','inventory_localized_content',l.id::text,'SYSTEM_MIGRATION','English SEO authority seeded from existing master SEO where missing.',
jsonb_build_object('entityId',l.entity_id,'before',jsonb_build_object('title',b.row_data->'seo_title','description',b.row_data->'seo_description'),'after',jsonb_build_object('title',l.seo_title,'description',l.seo_description))
from public.inventory_localized_content l left join inv_authority_local_before b on b.id=l.id
where l.language='EN' and (b.id is null or b.row_data->>'seo_title' is distinct from l.seo_title or b.row_data->>'seo_description' is distinct from l.seo_description);
insert into public.master_inventory_audit(event_type,domain,entity_table,entity_id,source,message,payload)
select 'INVENTORY_AUTHORITY_RECONCILIATION_20261210','INVENTORY','travel_info_airports',a."ID"::text,'SYSTEM_MIGRATION','Airport service aliases reconciled; unique conflicting values retained.',
jsonb_build_object('before',jsonb_build_object('wifi',b.row_data#>'{inventory_details,wifi}','wifiInfo',b.row_data#>'{inventory_details,wifiInfo}','accessibility',b.row_data#>'{inventory_details,accessibility}','accessibilityInfo',b.row_data#>'{inventory_details,accessibilityInfo}'),'after',jsonb_build_object('wifi',a.inventory_details->'wifi','wifiInfo',a.inventory_details->'wifiInfo','accessibility',a.inventory_details->'accessibility','accessibilityInfo',a.inventory_details->'accessibilityInfo'))
from inv_authority_airport_before b join public.travel_info_airports a on a."ID"=b.id where b.row_data->'inventory_details' is distinct from a.inventory_details;
