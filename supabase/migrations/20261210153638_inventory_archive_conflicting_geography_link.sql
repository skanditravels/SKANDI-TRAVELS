-- Retain the historical region link but resolve the audited contradiction against the containing parent.
do $$
declare old_row public.inventory_entity_relations%rowtype; new_row public.inventory_entity_relations%rowtype;
begin
 select r.* into strict old_row
 from public.inventory_entity_relations r
 join public.inventory_master_entities s on s.id=r.source_entity_id
 join public.inventory_master_entities t on t.id=r.target_entity_id
 where s.code='KRN-H06' and t.code='SE-NBL' and r.relation_type='REGION' and r.active
 and s.entity_type='HOTEL' and t.entity_type='REGION' for update of r;
 if exists(with recursive parents(id,parent_entity_id,depth) as (
 select m.id,m.parent_entity_id,1 from public.inventory_master_entities m where m.id=(select parent_entity_id from public.inventory_master_entities where id=old_row.source_entity_id)
 union all select m.id,m.parent_entity_id,p.depth+1 from parents p join public.inventory_master_entities m on m.id=p.parent_entity_id where p.depth<16
 ) select 1 from parents where id=old_row.target_entity_id) then
 raise exception 'Region is now in the canonical parent chain; reconciliation is no longer applicable';
 end if;
 update public.inventory_entity_relations set active=false,updated_at=now() where id=old_row.id returning * into new_row;
 insert into public.master_inventory_audit(event_type,domain,entity_table,entity_id,source,message,before_value,after_value,payload)
 values('INVENTORY_AUTHORITY_RECONCILIATION_20261210','INVENTORY','inventory_entity_relations',old_row.id::text,'SYSTEM_MIGRATION','Archived conflicting historical region link; canonical containing parent unchanged.',to_jsonb(old_row)::text,to_jsonb(new_row)::text,jsonb_build_object('before',to_jsonb(old_row),'after',to_jsonb(new_row)));
end $$;
