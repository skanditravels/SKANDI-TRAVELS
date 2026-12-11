create or replace function public.inventory_media_smart_defaults()
 returns trigger language plpgsql set search_path to 'public' as $function$
declare p jsonb;
begin
 new.payload:=coalesce(new.payload,'{}'::jsonb); p:=new.payload;
 new.role:=upper(coalesce(nullif(p->>'role',''),nullif(new.role,''),case when new.is_hero then 'HERO' when new.is_card then 'CARD' when new.is_mobile then 'MOBILE' when new.is_primary then 'PRIMARY' else 'GALLERY' end));
 if new.role not in ('PRIMARY','HERO','CARD','MOBILE','GALLERY','OG','LOGO','LOGO_LIGHT','LOGO_DARK','MAP','ROOM','THUMBNAIL') then new.role:='GALLERY'; end if;
 new.is_hero:=(new.role='HERO'); new.is_card:=(new.role='CARD'); new.is_mobile:=(new.role='MOBILE');
 new.is_primary:=case when new.role in ('LOGO_LIGHT','LOGO_DARK') then false else (new.role='PRIMARY') or coalesce(new.is_primary,false) end;
 new.storage_bucket:=coalesce(nullif(new.storage_bucket,''),nullif(p->>'storageBucket',''));
 new.storage_path:=coalesce(nullif(new.storage_path,''),nullif(p->>'storagePath',''));
 new.mime_type:=coalesce(nullif(new.mime_type,''),nullif(p->>'mimeType',''));
 if new.file_size_bytes is null and p ? 'fileSizeBytes' then begin new.file_size_bytes:=(p->>'fileSizeBytes')::bigint; exception when others then null; end; end if;
 if new.width_px is null and p ? 'width' then begin new.width_px:=(p->>'width')::integer; exception when others then null; end; end if;
 if new.height_px is null and p ? 'height' then begin new.height_px:=(p->>'height')::integer; exception when others then null; end; end if;
 new.source_kind:=upper(coalesce(nullif(new.source_kind,''),nullif(p->>'sourceKind',''),case when new.storage_path is not null then 'UPLOAD' else 'URL' end));
 if new.source_kind not in ('URL','UPLOAD','MIGRATED') then new.source_kind:='URL'; end if;
 new.updated_at:=now(); return new;
end $function$;
