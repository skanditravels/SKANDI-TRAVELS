-- Requires walkaround_settings and asset studio metadata. Service-only entry.
begin;
create or replace function public.inventory_import_walkaround(
  p_id uuid, p_owner uuid, p_equipment text, p_operator text,
  p_scenes jsonb, p_views jsonb, p_pins jsonb, p_points jsonb
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  rec jsonb;
  image text;
  stops integer := jsonb_array_length(p_scenes)+jsonb_array_length(p_views);
  points integer := jsonb_array_length(p_pins)+jsonb_array_length(p_points);
begin
  if p_owner is null or stops>80 or points>500 or jsonb_array_length(p_scenes)<1 then
    raise exception 'Invalid draft input';
  end if;
  perform 1 from public.travel_info_aircraft
    where id=p_id and status='DRAFT' and customer_visible is false
    and upper(aircraft_code)=p_equipment and upper(airline_code)=p_operator for update;
  if not found or exists(select 1 from public.travel_info_aircraft_views where aircraft_id=p_id)
    or exists(select 1 from public.travel_info_aircraft_walk_scenes where aircraft_id=p_id)
  then raise exception 'Draft is not empty or no longer available'; end if;
  for rec in select value from jsonb_array_elements(p_scenes||p_views) loop
    select public_url into image from public.platform_assets
      where id=(rec->>'asset_id')::uuid and status='ACTIVE' and visibility='PUBLIC' and asset_type='IMAGE'
        and coalesce(studio_metadata->>'rights','')<>'Restricted'
        and coalesce(nullif(studio_metadata->>'expiry','')::date,current_date)>=current_date for share;
    if image is null or image is distinct from rec->>'image_url' or (rec->>'aircraft_id')::uuid is distinct from p_id
      then raise exception 'Image or aircraft changed'; end if;
    if rec->>'cabin_id' is not null then
      perform 1 from public.travel_info_aircraft_cabins
        where id=(rec->>'cabin_id')::uuid and aircraft_id=p_id and active is true for share;
      if not found then raise exception 'Cabin changed'; end if;
    end if;
  end loop;

  insert into public.travel_info_aircraft_walk_scenes
    (id,aircraft_id,scene_code,title,short_title,summary,image_url,forward_scene_code,back_scene_code,active,sort_order)
  select id,aircraft_id,scene_code,title,short_title,summary,image_url,forward_scene_code,back_scene_code,active,sort_order
    from jsonb_populate_recordset(null::public.travel_info_aircraft_walk_scenes,p_scenes);
  insert into public.travel_info_aircraft_views
    (id,aircraft_id,cabin_id,view_code,label,view_type,image_url,alt_text,caption,credit,is_default,active,sort_order)
  select id,aircraft_id,cabin_id,view_code,label,view_type,image_url,alt_text,caption,credit,is_default,active,sort_order
    from jsonb_populate_recordset(null::public.travel_info_aircraft_views,p_views);
  insert into public.travel_info_aircraft_scene_hotspots
    (scene_id,hotspot_code,label,title,description,hotspot_type,x,y,action,active,sort_order,walkaround_settings)
  select scene_id,hotspot_code,label,title,description,hotspot_type,x,y,action,active,sort_order,walkaround_settings
    from jsonb_populate_recordset(null::public.travel_info_aircraft_scene_hotspots,p_pins);
  insert into public.travel_info_aircraft_hotspots
    (view_id,hotspot_code,label,title,description,x,y,action,active,sort_order,walkaround_settings)
  select view_id,hotspot_code,label,title,description,x,y,action,active,sort_order,walkaround_settings
    from jsonb_populate_recordset(null::public.travel_info_aircraft_hotspots,p_points);

  insert into public.platform_asset_usages
    (asset_id,system,record_type,record_id,usage_role,field_name,active,payload,created_by_agent_user_id)
  select (v->>'asset_id')::uuid,'Inventory Control',case when v?'scene_code' then 'AIRCRAFT_SCENE' else 'AIRCRAFT_VIEW' end,
    v->>'id','image_url','image_url',true,'{}'::jsonb,p_owner
    from jsonb_array_elements(p_scenes||p_views) v;
  update public.travel_info_aircraft set walkthrough_start_scene_code=p_scenes->0->>'scene_code' where id=p_id;
  return jsonb_build_object('aircraftId',p_id,'stops',stops,'points',points);
end $$;
revoke all on function public.inventory_import_walkaround(uuid,uuid,text,text,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.inventory_import_walkaround(uuid,uuid,text,text,jsonb,jsonb,jsonb,jsonb) to service_role;
commit;
