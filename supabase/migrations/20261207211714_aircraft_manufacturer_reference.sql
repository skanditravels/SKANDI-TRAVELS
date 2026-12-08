-- Existing aircraft manufacturer labels are the source for these initial reference records.
-- Preserve old text field and all aircraft configurations; do not infer unknown labels.
alter table public.travel_info_aircraft add column manufacturer_id uuid;
alter table public.travel_info_aircraft
  add constraint travel_info_aircraft_manufacturer_id_fkey
  foreign key (manufacturer_id) references public.inventory_master_entities(id) on delete restrict;
create index travel_info_aircraft_manufacturer_id_idx on public.travel_info_aircraft(manufacturer_id);
comment on column public.travel_info_aircraft.manufacturer_id is 'Canonical aircraft manufacturer reference. Existing manufacturer text is a compatibility display value.';

insert into public.inventory_master_entities
  (public_id,entity_type,code,name,status,active,customer_visible,staff_visible,altea_visible,featured,homepage_featured,source,source_reference,details,seo)
select 'MANUFACTURER-'||x.code,'MANUFACTURER',x.code,x.name,'REVIEW',true,false,true,true,false,false,'SKANDI','travel_info_aircraft.manufacturer',
  jsonb_build_object('manufacturerType','AIRCRAFT'),jsonb_build_object('noIndex',true,'indexable',false)
from (values ('AIRBUS','Airbus'),('BOEING','Boeing'),('EMBRAER','Embraer'),('BOMBARDIER','Bombardier'),('ATR','ATR'),('DE-HAVILLAND-CANADA','De Havilland Canada')) x(code,name)
where exists(select 1 from public.travel_info_aircraft a where lower(btrim(a.manufacturer))=lower(x.name))
and not exists(select 1 from public.inventory_master_entities m where m.entity_type='MANUFACTURER' and lower(btrim(m.name))=lower(x.name))
on conflict (entity_type,code) do nothing;

update public.travel_info_aircraft a
set manufacturer_id=m.id
from (
  select lower(btrim(name)) as key,(array_agg(id))[1] as id
  from public.inventory_master_entities
  where entity_type='MANUFACTURER' and active and details->>'manufacturerType'='AIRCRAFT'
  group by lower(btrim(name)) having count(*)=1
) m
where a.manufacturer_id is null and lower(btrim(a.manufacturer))=m.key;

-- Invoker-rights triggers use existing access; no RLS or table grants are expanded.
create function public.inventory_aircraft_manufacturer_sync() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $fn$
declare manufacturer_name text;
begin
  if new.manufacturer_id is null and nullif(btrim(new.manufacturer),'') is not null then
    select (array_agg(id))[1] into new.manufacturer_id
    from public.inventory_master_entities
    where entity_type='MANUFACTURER' and active and details->>'manufacturerType'='AIRCRAFT'
      and lower(btrim(name))=lower(btrim(new.manufacturer))
    having count(*)=1;
  end if;
  if new.manufacturer_id is not null then
    select name into manufacturer_name from public.inventory_master_entities
      where id=new.manufacturer_id and entity_type='MANUFACTURER'
        and details->>'manufacturerType'='AIRCRAFT'
        and (active or (tg_op='UPDATE' and old.manufacturer_id=new.manufacturer_id))
      for share;
    if not found then raise exception 'Select an existing aircraft manufacturer reference' using errcode='23514'; end if;
    new.manufacturer=manufacturer_name;
  end if;
  return new;
end;
$fn$;
create trigger inventory_aircraft_manufacturer_sync_trg
before insert or update of manufacturer_id,manufacturer on public.travel_info_aircraft
for each row execute function public.inventory_aircraft_manufacturer_sync();

create function public.inventory_manufacturer_reference_guard() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $fn$
begin
  if exists(select 1 from public.travel_info_aircraft where manufacturer_id=old.id) then
    if new.entity_type is distinct from 'MANUFACTURER' or new.details->>'manufacturerType' is distinct from 'AIRCRAFT' then
      raise exception 'Aircraft still reference this manufacturer; do not change its category' using errcode='23514';
    end if;
    if new.name is distinct from old.name then
      update public.travel_info_aircraft set manufacturer=new.name where manufacturer_id=new.id;
    end if;
  end if;
  return new;
end;
$fn$;
create trigger inventory_manufacturer_reference_guard_trg
after update of entity_type,details,name on public.inventory_master_entities
for each row when (old.entity_type='MANUFACTURER')
execute function public.inventory_manufacturer_reference_guard();

revoke all on function public.inventory_aircraft_manufacturer_sync() from public,anon,authenticated;
revoke all on function public.inventory_manufacturer_reference_guard() from public,anon,authenticated;
grant execute on function public.inventory_aircraft_manufacturer_sync() to service_role;
grant execute on function public.inventory_manufacturer_reference_guard() to service_role;
