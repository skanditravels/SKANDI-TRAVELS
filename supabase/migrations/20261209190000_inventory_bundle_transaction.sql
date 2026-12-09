-- IC-01. Apply before deploying the matching Inventory Control backend.
-- The staff backend builds this plan after authorization and validation.
-- PostgREST runs the function in one transaction. Any exception rolls it back.
create function public.inventory_commit_bundle(
  p_type text,
  p_id text,
  p_primary jsonb,
  p_expected jsonb,
  p_changes jsonb,
  p_children uuid[],
  p_actor uuid,
  p_actor_name text,
  p_payload jsonb,
  p_commit_id uuid
) returns uuid
language plpgsql
security invoker
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  main_table text := case p_type
    when 'AIRLINE' then 'travel_info_airlines'
    when 'AIRPORT' then 'travel_info_airports'
    else 'inventory_master_entities'
  end;
  main_key text := case when main_table = 'inventory_master_entities' then 'id' else 'ID' end;
  is_master boolean := main_key = 'id';
  main_id_type text := case when p_type = 'AIRLINE' then 'text' else 'uuid' end;
  actual jsonb;
  actual_children jsonb;
  saved jsonb;
  child_spec record;
  change jsonb;
  operation text;
  dest_table text;
  key_name text;
  object_id text;
  values_json jsonb;
  columns_sql text;
  assignments_sql text;
  child_key text;
  owner_column text;
  owner_value text;
  owner_type_column text;
  matches integer;
  cycle_found boolean;
  previous_parent_ids jsonb;
begin
  if p_id is null or p_commit_id is null or jsonb_typeof(p_primary) is distinct from 'object'
    or jsonb_typeof(p_expected) is distinct from 'object'
    or jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) > 3100 then
    raise exception 'INVALID_INVENTORY_BUNDLE' using errcode = '22023';
  end if;

  -- Briefly serialize writes to the shared read set. The reference relation and
  -- catalog keys are text and cannot rely on foreign-key row locks to stop inserts.
  -- Reads of the inventory stay available. A lock timeout aborts the entire save.
  lock table public.inventory_master_entities, public.inventory_localized_content,
    public.inventory_media_assets, public.inventory_entity_relations,
    public.inventory_catalog_entries in share row exclusive mode;

  if exists (
    select 1 from public.master_inventory_audit
    where id = p_commit_id and entity_id = p_id and event_type = 'INVENTORY_BUNDLE_SAVED'
      and created_by_agent_user_id is not distinct from p_actor
  ) then
    return p_commit_id;
  end if;

  execute format('select to_jsonb(t) from public.%I t where t.%I = $1::%s for update', main_table, main_key, main_id_type)
    into actual using p_id;
  if coalesce(actual, 'null'::jsonb) is distinct from p_expected->'primary'
    or (is_master and (p_primary->>'entity_type' is distinct from p_type
      or (actual is not null and actual->>'entity_type' is distinct from p_type))) then
    raise exception 'INVENTORY_RECORD_CHANGED' using errcode = '40001';
  end if;

  for child_spec in
    select * from (values
      ('inventory_localized_content', 'localized', 'entity_id', null::text),
      ('inventory_media_assets', 'media', 'entity_id', null::text),
      ('inventory_entity_relations', 'relations',
        case when is_master then 'source_entity_id' else 'source_record_id' end,
        case when is_master then null else 'source_record_type' end),
      ('inventory_catalog_entries', 'catalog',
        case when is_master then 'target_entity_id' else 'target_record_id' end,
        case when is_master then null else 'target_record_type' end)
    ) as t(table_name, snapshot_key, owner_key, owner_type_key)
  loop
    if not is_master and child_spec.snapshot_key in ('localized', 'media') then
      continue;
    end if;
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t) order by t.id), ''[]''::jsonb) from public.%I t where t.%I = $1::%s%s',
      child_spec.table_name, child_spec.owner_key, case when is_master then 'uuid' else 'text' end,
      case when child_spec.owner_type_key is null then '' else format(' and t.%I = $2', child_spec.owner_type_key) end
    ) into actual_children using p_id, p_type;
    if actual_children is distinct from (
      select coalesce(jsonb_agg(rows.item order by (rows.item->>'id')::uuid), '[]'::jsonb)
      from jsonb_array_elements(p_expected->child_spec.snapshot_key) as rows(item)
    ) then
      raise exception 'INVENTORY_RECORD_CHANGED' using errcode = '40001';
    end if;
  end loop;

  for change in
    select entry.item
    from jsonb_array_elements(jsonb_build_array(jsonb_build_object(
      'table', main_table, 'method', case when actual is null then 'POST' else 'PATCH' end,
      'id', p_id, 'body', p_primary
    )) || p_changes) with ordinality as entry(item, seq)
    order by entry.seq
  loop
    dest_table := change->>'table';
    operation := change->>'method';
    object_id := change->>'id';
    values_json := change->'body';
    key_name := 'id';

    if dest_table = main_table then
      key_name := main_key;
      if object_id is distinct from p_id or operation not in ('POST', 'PATCH') then
        raise exception 'INVALID_INVENTORY_PRIMARY_CHANGE' using errcode = '22023';
      end if;
      if operation = 'POST' then
        values_json := values_json || jsonb_build_object(main_key, p_id);
      end if;
    else
      -- Bind every child change to the verified owner, including inserts.
      owner_type_column := null;
      case dest_table
        when 'inventory_localized_content' then
          child_key := 'localized'; owner_column := 'entity_id';
        when 'inventory_media_assets' then
          child_key := 'media'; owner_column := 'entity_id';
        when 'inventory_entity_relations' then
          child_key := 'relations';
          owner_column := case when is_master then 'source_entity_id' else 'source_record_id' end;
          owner_type_column := case when is_master then null else 'source_record_type' end;
        when 'inventory_catalog_entries' then
          child_key := 'catalog';
          owner_column := case when is_master then 'target_entity_id' else 'target_record_id' end;
          owner_type_column := case when is_master then null else 'target_record_type' end;
        else
          raise exception 'INVALID_INVENTORY_CHILD_TABLE' using errcode = '22023';
      end case;
      owner_value := values_json->>owner_column;
      if (not is_master and child_key in ('localized','media'))
        or (operation = 'POST' and owner_value is distinct from p_id)
        or (values_json ? owner_column and owner_value is distinct from p_id)
        or (owner_type_column is not null and (operation = 'POST' or values_json ? owner_type_column)
          and values_json->>owner_type_column is distinct from p_type)
        or (operation in ('PATCH', 'DELETE') and not exists (
          select 1 from jsonb_array_elements(p_expected->child_key) as rows(item) where rows.item->>'id' = object_id
        )) then
        raise exception 'INVALID_INVENTORY_CHILD_OWNER' using errcode = '22023';
      end if;
    end if;

    if operation = 'DELETE' then
      execute format('delete from public.%I where id = $1::uuid', dest_table) using object_id;
    elsif operation in ('POST', 'PATCH') then
      if jsonb_typeof(values_json) is distinct from 'object'
        or (operation = 'PATCH' and values_json ? key_name)
        or (dest_table <> main_table and values_json ? 'id')
        or values_json ?| array['created_at','updated_at'] then
        raise exception 'INVALID_INVENTORY_WRITE_BODY' using errcode = '22023';
      end if;
      select string_agg(format('%I', col), ', ' order by col),
             string_agg(format('%I = r.%I', col, col), ', ' order by col)
      into columns_sql, assignments_sql
      from jsonb_object_keys(values_json) as fields(col);
      if columns_sql is null then
        raise exception 'EMPTY_INVENTORY_WRITE_BODY' using errcode = '22023';
      end if;
      if operation = 'POST' then
        execute format(
          'insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)',
          dest_table, columns_sql, columns_sql, dest_table
        ) using values_json;
      else
        execute format(
          'update public.%I as t set %s from jsonb_populate_record(null::public.%I, $1) as r where t.%I = $2::%s',
          dest_table, assignments_sql, dest_table, key_name,
          case when dest_table = main_table then main_id_type else 'uuid' end
        ) using values_json, object_id;
      end if;
    else
      raise exception 'INVALID_INVENTORY_WRITE_METHOD' using errcode = '22023';
    end if;
    get diagnostics matches = row_count;
    if matches <> 1 then
      raise exception 'INVENTORY_RECORD_CHANGED' using errcode = '40001';
    end if;
  end loop;

  execute format('select to_jsonb(t) from public.%I t where t.%I = $1::%s', main_table, main_key, main_id_type)
    into strict saved using p_id;
  if coalesce(cardinality(p_children), 0) > 0 then
    if not is_master or nullif(saved->>'parent_entity_id', '') is null
      or p_id::uuid = any(p_children) or (saved->>'parent_entity_id')::uuid = any(p_children) then
      raise exception 'INVALID_INVENTORY_REPARENT' using errcode = '22023';
    end if;
    select jsonb_object_agg(id::text, parent_entity_id)
      into previous_parent_ids from public.inventory_master_entities where id = any(p_children);
    perform public.inventory_insert_geography_level(p_id::uuid, (saved->>'parent_entity_id')::uuid, p_children, p_actor);
  end if;

  if is_master and (actual->'parent_entity_id' is distinct from saved->'parent_entity_id' or cardinality(p_children) > 0) then
    with recursive parents(id, parent_id, visited, cyclic) as (
      select e.id, e.parent_entity_id, array[e.id], false
      from public.inventory_master_entities e where e.id = p_id::uuid
      union all
      select e.id, e.parent_entity_id, p.visited || e.id, e.id = any(p.visited)
      from parents p join public.inventory_master_entities e on e.id = p.parent_id
      where not p.cyclic
    )
    select exists (select 1 from parents where cyclic) into cycle_found;
    if cycle_found then
      raise exception 'INVENTORY_GEOGRAPHY_CYCLE' using errcode = '23514';
    end if;
  end if;

  insert into public.master_inventory_audit (
    id, event_type, domain, entity_table, entity_id, source, message, payload,
    created_by_agent_user_id, created_by_name
  ) values (
    p_commit_id, 'INVENTORY_BUNDLE_SAVED', 'INVENTORY_CONTROL', main_table, p_id, 'SKANDI_CORE_INVENTORY',
    p_type || ' ' || coalesce(saved->>'code', saved->>'iataCode', saved->>'iata', p_id) || ' saved.',
    coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('status', saved->>'status', 'reparented', p_children),
    p_actor, p_actor_name
  );
  if coalesce(cardinality(p_children),0)>0 then
    insert into public.master_inventory_audit (
      event_type, domain, entity_table, entity_id, source, message, payload,
      created_by_agent_user_id, created_by_name
    )
    select 'INVENTORY_GEOGRAPHY_REPARENTED', 'INVENTORY_CONTROL', main_table, child::text,
      'SKANDI_CORE_INVENTORY', 'Geographic parent changed.',
      jsonb_build_object('fieldChanges', jsonb_build_array(jsonb_build_object(
        'path', 'parentEntityId', 'before', previous_parent_ids->>child::text, 'after', p_id))),
      p_actor, p_actor_name
    from unnest(p_children) as moved(child)
    where previous_parent_ids->>child::text is distinct from p_id;
  end if;
  return p_commit_id;
end;
$$;

revoke all on function public.inventory_commit_bundle(text, text, jsonb, jsonb, jsonb, uuid[], uuid, text, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.inventory_commit_bundle(text, text, jsonb, jsonb, jsonb, uuid[], uuid, text, jsonb, uuid)
  to service_role;
