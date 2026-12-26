// /src/backend/SKANDI_CORE/assets.js
// SKANDI Platform Asset Library — canonical asset business logic.
// Recovery R-003.3 business logic; R-003.13 canonical import-path convergence.
//
// One physical file = one platform_assets row.
// Many systems/records may reference the same physical asset through platform_asset_usages.
// New uploads are allowed only to skandi-public-assets / skandi-private-assets.

import { randomUUID } from "crypto";
import {
  restRequest,
  storageCreateSignedUploadUrl,
  storageCreateSignedReadUrl,
  storageGetObjectInfo,
  storageGetPublicUrl
} from "backend/SKANDI_CORE/supabaseServer";
import { getStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";

export const ASSET_CORE_VERSION = "2026.12.10-DAM";

const PUBLIC_BUCKET = "skandi-public-assets";
const PRIVATE_BUCKET = "skandi-private-assets";
const ACTIVE = "ACTIVE";
const LIBRARY_ROOTS = new Set([
  "SKANDI","AIRLINES","AIRCRAFT","AIRPORTS","COUNTRIES","DESTINATIONS","AREAS",
  "HOTELS","TRANSFERS","TOURS","ACTIVITIES","TICKETS","CAR RENTAL","SUPPLIERS",
  "PARTNERS","EMPLOYEES","UNIFORMS","VOY"
]);
const MAX_PUBLIC_BYTES = 100 * 1024 * 1024;
const MAX_PRIVATE_BYTES = 200 * 1024 * 1024;

const PUBLIC_MIME = new Set([
  "image/jpeg","image/png","image/webp","image/avif","image/gif","image/svg+xml",
  "application/pdf","video/mp4","video/webm","audio/mpeg","audio/wav"
]);
const PRIVATE_MIME = new Set([
  ...PUBLIC_MIME,
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain","text/csv","application/json"
]);

const clean=(v,max=10000)=>String(v??"").trim().slice(0,max);
const upper=(v,max=10000)=>clean(v,max).toUpperCase();
const lower=(v,max=10000)=>clean(v,max).toLowerCase();
const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const isUuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean(v,80));
const qeq=v=>`eq.${clean(v,500)}`;

function uniqueStrings(value){
  return [...new Set(arr(value).map(x=>clean(x,300)).filter(Boolean))];
}
function slugSegment(value,fallback="general"){
  const out=lower(value,240)
    .normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,120);
  return out||fallback;
}
function safeFileName(name){
  const input=clean(name,240).normalize("NFKD").replace(/[\u0300-\u036f]/g,"");
  const dot=input.lastIndexOf(".");
  const rawBase=dot>0?input.slice(0,dot):input;
  const rawExt=dot>0?input.slice(dot+1):"";
  const base=slugSegment(rawBase,"asset").slice(0,140);
  const ext=rawExt.replace(/[^a-z0-9]/gi,"").toLowerCase().slice(0,12);
  return ext?`${base}.${ext}`:base;
}
// Public objects use a short, stable location. Dates, roles and categories
// remain searchable metadata, not separate storage folder levels.
// Keep private storage conventions unchanged.
function assetUploadStoragePath({libraryRoot,libraryFolder,librarySubfolder,category,mimeType,originalName,visibility,id=randomUUID(),date=new Date()}){
  const subParts=librarySubfolder?librarySubfolder.split(/[/>]+/).map(v=>slugSegment(v)).filter(Boolean):[];
  const root=slugSegment(libraryRoot),folder=slugSegment(libraryFolder);
  const file=`${id}-${safeFileName(originalName)}`;
  if(visibility==="PUBLIC"){
    const group=subParts.length?slugSegment(subParts.join("-")):"";
    return [root,folder,group,file].filter(Boolean).join("/");
  }
  return [root,folder,...subParts,slugSegment(category||classifyAssetType(mimeType,originalName).toLowerCase()),String(date.getUTCFullYear()),String(date.getUTCMonth()+1).padStart(2,"0"),file].join("/");
}
function extensionOf(name){
  const safe=safeFileName(name);
  const i=safe.lastIndexOf(".");
  return i>0?safe.slice(i+1):"";
}
function classifyAssetType(mime,name=""){
  const m=lower(mime,180);
  if(m.startsWith("image/"))return"IMAGE";
  if(m.startsWith("video/"))return"VIDEO";
  if(m.startsWith("audio/"))return"AUDIO";
  if(m==="application/pdf")return"DOCUMENT";
  if(/\.(doc|docx|xls|xlsx|ppt|pptx|csv|txt|json)$/i.test(name))return"DOCUMENT";
  return"OTHER";
}
function publicAssetUrl(asset){
  return asset.visibility === "PUBLIC" && PUBLIC_BUCKETS.has(asset.bucket) ? clean(asset.public_url,5000) : "";
}
function normalizeAsset(row={}){
  return{
    id:clean(row.id,80),assetCode:clean(row.asset_code,120),
    bucket:clean(row.bucket,120),storagePath:clean(row.storage_path,3000),
    visibility:upper(row.visibility,20),assetType:upper(row.asset_type,30),
    mimeType:lower(row.mime_type,180),originalName:clean(row.original_name,300),
    displayName:clean(row.display_name,300),extension:lower(row.extension,20),
    sizeBytes:Number(row.size_bytes||0),sha256:lower(row.sha256,80),
    legacyEtag:clean(row.legacy_etag,300),libraryRoot:clean(row.library_root,180),
    libraryFolder:clean(row.library_folder,240),librarySubfolder:clean(row.library_subfolder,500),
    folderPath:clean(row.folder_path,1000),category:clean(row.category,180),
    brand:clean(row.brand,180),system:clean(row.system,180),tags:arr(row.tags),
    altText:clean(row.alt_text,1000),caption:clean(row.caption,3000),credit:clean(row.credit,2000),
    widthPx:row.width_px??null,heightPx:row.height_px??null,status:upper(row.status,30),
    studio:publicStudioMetadata(row),source:clean(row.source,120),publicUrl:publicAssetUrl(row),
    previewUrl:row.visibility==="PUBLIC"?publicAssetUrl(row):"",
    createdAt:row.created_at||"",updatedAt:row.updated_at||""
  };
}
function actorId(session){return isUuid(session?.profile?.id)?session.profile.id:null}

function canWriteAssets(session){
  const profile=obj(session.profile);
  const keys=new Set([
    ...arr(session.permissionKeys),...arr(session.permissions),...arr(session.allowedApps),
    ...arr(session.permissionGroups),...arr(profile.permissionKeys),...arr(profile.allowedApps),
    ...arr(profile.permissionGroups)
  ].map(x=>lower(typeof x==="string"?x:(x?.id||x?.key||x?.permission),160)).filter(Boolean));

  return (
    lower(session.permissionPreset||profile.permissionPreset,80)==="all" ||
    session.canManage===true || profile.canManage===true ||
    ["system-admin","asset-library","inventory-control","media-control","marketing","content","newsroom",
     "docunet","uniform-center","hr","travel-info"].some(k=>keys.has(k))
  );
}
async function requireAssetAccess({write=false}={}){
  const session=await getStaffPortalSessionCore();
  if(!session?.loggedIn||!session?.authorized){
    const e=new Error("ASSET_AUTH_REQUIRED");e.code="ASSET_AUTH_REQUIRED";throw e;
  }
  if(write&&!canWriteAssets(session)){
    const e=new Error("ASSET_WRITE_ACCESS_DENIED");e.code="ASSET_WRITE_ACCESS_DENIED";throw e;
  }
  return session;
}
async function select(table,query={}){
  const rows=await restRequest({table,method:"GET",query,prefer:""});
  return arr(rows);
}
// Public metadata and private staff uploads share a table. Document stores
// authorize their own reads (DocuNet revisions and ALTEA booking workspaces).
// A supplied asset id, folder, usage label or manager flag cannot stand in for
// ownership. Keep the database filter and the row check in sync.
const PUBLIC_BUCKETS = new Set([PUBLIC_BUCKET, "aircraft-assets", "inventory-media", "uniform-assets"]);
const LIBRARY_SYSTEMS = new Set(["MEDIA_CONTROL", "Media Control", "Inventory Control", "Platform"]);
function libraryScope(session){
  const clauses = ["and(visibility.eq.PUBLIC,bucket.in.(" + [...PUBLIC_BUCKETS].join(",") + "))"];
  const owner = actorId(session);
  if(owner && canWriteAssets(session)){
    const systems = [...LIBRARY_SYSTEMS].map(value => '"' + value + '"').join(",");
    clauses.push("and(visibility.eq.PRIVATE,bucket.eq." + PRIVATE_BUCKET +
      ",created_by_agent_user_id.eq." + owner + ",source.eq.SKANDI_ASSET_LIBRARY,system.in.(" + systems + "))");
  }
  return {or:"(" + clauses.join(",") + ")"};
}
function readableAsset(row, session){
  if(!row || row.status !== ACTIVE) return false;
  if(row.visibility === "PUBLIC") return PUBLIC_BUCKETS.has(row.bucket);
  const owner = actorId(session);
  return row.visibility === "PRIVATE" && row.bucket === PRIVATE_BUCKET &&
    row.source === "SKANDI_ASSET_LIBRARY" && LIBRARY_SYSTEMS.has(row.system) &&
    !!owner && owner === row.created_by_agent_user_id && canWriteAssets(session);
}
async function readAsset(id, session){
  if(!isUuid(id)) throw new Error("ASSET_ID_INVALID");
  const row = (await select("platform_assets",{
    select:"*", id:qeq(id), status:"eq.ACTIVE", ...libraryScope(session), limit:"1"
  }))[0];
  if(row?.id !== id || !readableAsset(row, session)) throw new Error("ASSET_NOT_FOUND");
  return row;
}
async function assertPrivateUsage(row){
  // A usage can veto access, never grant it. Reject incomplete evidence too.
  const links = await restRequest({table:"platform_asset_usages", method:"GET", prefer:"",
    query:{select:"system,record_type",asset_id:qeq(row.id),active:"eq.true",limit:"251"}});
  if(!Array.isArray(links) || links.length > 250 || links.some(link =>
    link.system !== row.system || ["ALTEA_DOCUMENT","OPERATIONAL_MANIFEST"].includes(upper(link.record_type,120))
  )) throw new Error("ASSET_NOT_FOUND");
}
function dedupeKey(row={}){
  if(clean(row.sha256,80))return`SHA:${lower(row.sha256,80)}`;
  if(clean(row.legacy_etag,300)&&Number(row.size_bytes||0)>0){
    return`LEG:${clean(row.legacy_etag,300)}:${Number(row.size_bytes)}`;
  }
  return"";
}
async function possibleLegacyMatches(session,{sizeBytes,mimeType,originalName}){
  if(!Number(sizeBytes))return[];
  const rows=await select("platform_assets",{
    select:"*",status:"eq.ACTIVE",...libraryScope(session),size_bytes:`eq.${Number(sizeBytes)}`,limit:"80"
  });
  const mime=lower(mimeType,180),name=lower(originalName,300);
  return rows
    .filter(r=>readableAsset(r,session)&&!r.sha256)
    .filter(r=>!mime||lower(r.mime_type,180)===mime)
    .sort((a,b)=>{
      const an=lower(a.original_name,300)===name?1:0;
      const bn=lower(b.original_name,300)===name?1:0;
      return bn-an;
    })
    .slice(0,20)
    .map(normalizeAsset);
}
async function exactShaMatches(session,sha256,visibility){
  const hash=lower(sha256,80);
  if(!/^[a-f0-9]{64}$/.test(hash))return[];
  const rows = (await select("platform_assets",{
    select:"*",status:"eq.ACTIVE",...libraryScope(session),sha256:qeq(hash),order:"created_at.asc",limit:"50"
  })).filter(row=>readableAsset(row,session));
  // A private upload must never resolve to an existing public URL, or vice versa.
  if(visibility && rows.length && !rows.some(row=>row.visibility===visibility)){
    throw new Error("ASSET_VISIBILITY_MISMATCH");
  }
  return rows.filter(row=>!visibility||row.visibility===visibility).map(normalizeAsset);
}

// Search terms are accent-insensitive and conjunctive, across the complete
// eligible register. No private URLs or original bytes are loaded by search.
function searchText(value){return String(value??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()}
function assetSearchMatches(asset,query){
  const terms=searchText(query).split(/\s+/).filter(Boolean);
  const hay=searchText([asset.displayName,asset.originalName,asset.assetCode,asset.libraryRoot,asset.libraryFolder,asset.librarySubfolder,asset.category,asset.brand,asset.system,asset.altText,asset.caption,asset.credit,...asset.tags,...arr(asset.relatedInventory).flatMap(x=>[x.name,x.code,x.type])].join(" "));
  return terms.every(term=>hay.includes(term));
}
function assetCollections(asset){
  const map={COUNTRIES:"Geography",DESTINATIONS:"Geography",AREAS:"Geography",HOTELS:"Hotels & resorts",AIRLINES:"Airlines & aircraft",AIRCRAFT:"Airlines & aircraft",AIRPORTS:"Airports",TRANSFERS:"Transfers & experiences",TOURS:"Transfers & experiences",ACTIVITIES:"Transfers & experiences",TICKETS:"Transfers & experiences","CAR RENTAL":"Transfers & experiences",SKANDI:"Brand & marketing",VOY:"VOY editorial",EMPLOYEES:"Employee resources",UNIFORMS:"Uniforms"};
  return [...new Set([map[asset.libraryRoot],...asset.tags.filter(t=>/^collection:/i.test(t)).map(t=>t.slice(11).trim()),...(["DOCUMENT","FORM"].includes(asset.assetType)?["Documents & forms"]:[])].filter(Boolean))];
}
function decorateAsset(asset){
  const width=Number(asset.widthPx),height=Number(asset.heightPx);
  const orientation=width>0&&height>0?(width===height?"Square":width>height?"Landscape":"Portrait"):"Unknown";
  return {...asset,collections:assetCollections(asset),orientation};
}
// Resolve current inventory names/codes from the existing usage register, not
// copied tags. Only staff workspace requests need this extra search metadata.
const INVENTORY_LINK_TYPES=new Set(["COUNTRY","STATE","REGION","CITY","DESTINATION","AREA","HOTEL","AIRPORT","AIRLINE","AIRLINE_GROUP","SUPPLIER","BRAND","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY","FLIGHT","PORT_TERMINAL","POINT_OF_INTEREST"]);
async function enrichInventoryAssetLinks(rows){
  const ids=rows.map(a=>a.id).filter(isUuid), links=[];
  let incomplete=false;
  for(let i=0;i<ids.length;i+=100){
    const group=ids.slice(i,i+100);
    const found=await select("platform_asset_usages",{select:"asset_id,record_id,record_type",asset_id:`in.(${group.join(",")})`,system:qeq("Inventory Control"),active:"eq.true",order:"id.asc",limit:"1000"});
    if(found.length===1000)incomplete=true;
    links.push(...found.filter(u=>isUuid(u.record_id)&&INVENTORY_LINK_TYPES.has(u.record_type)));
  }
  const records=new Map(),visited=new Set();
  let pending=[...new Set(links.map(u=>u.record_id))];
  // Include the containing geography so a property photo can be found by the
  // current city/country without mutating its name, tags or placement.
  for(let depth=0;depth<8&&pending.length;depth++){
    const next=new Set();
    for(let start=0;start<pending.length;start+=100){
      const batch=pending.slice(start,start+100).filter(id=>!visited.has(id));
      if(!batch.length)continue;batch.forEach(id=>visited.add(id));
      const data=await select("inventory_canonical_entities_v",{select:"id,entity_type,name,code,parent_entity_id",id:`in.(${batch.join(",")})`,limit:String(batch.length)});
      for(const item of data){if(!batch.includes(item.id))continue;records.set(item.id,item);if(isUuid(item.parent_entity_id)&&!visited.has(item.parent_entity_id))next.add(item.parent_entity_id);}
    }
    pending=[...next];
  }
  const byAsset=new Map();
  for(const link of links){
    const rec=records.get(link.record_id);
    if(!rec||!(rec.entity_type===link.record_type||(link.record_type==="DESTINATION"&&["CITY","REGION","AREA","DESTINATION"].includes(rec.entity_type))))continue;
    const linked=byAsset.get(link.asset_id)||new Map();
    for(let p=rec,depth=0;p&&depth<8;depth++,p=records.get(p.parent_entity_id)){
      if(!INVENTORY_LINK_TYPES.has(p.entity_type))break;
      linked.set(p.id,{name:clean(p.name,300),code:clean(p.code,180),type:p.entity_type});
    }
    byAsset.set(link.asset_id,linked);
  }
  return rows.map(a=>({...a,relatedInventory:[...(byAsset.get(a.id)?.values()||[])],...(incomplete?{relatedInventoryIncomplete:true}:{})}));
}
export async function listAssetsCore(input={}){
  const session=await requireAssetAccess();
  const pageSize=Math.min(1000,Math.max(1,Math.floor(Number(input.limit)||1000)));
  const offset=Math.min(1000000,Math.max(0,Math.floor(Number(input.offset)||0)));
  const order=input.workspace===true?"id.asc":"library_root.asc,library_folder.asc,display_name.asc,id.asc";
  const query={select:"*",status:"eq.ACTIVE",...libraryScope(session),order,limit:String(pageSize),offset:String(offset)};
  if(clean(input.visibility))query.visibility=qeq(upper(input.visibility,20));
  if(clean(input.assetType))query.asset_type=qeq(upper(input.assetType,30));
  if(clean(input.libraryRoot))query.library_root=qeq(clean(input.libraryRoot,180));
  if(clean(input.libraryFolder))query.library_folder=qeq(clean(input.libraryFolder,240));
  if(clean(input.category))query.category=qeq(clean(input.category,180));
  let rows,hasMore,total;
  const search=clean(input.search,200);
  if(search){
    // Complete bounded scan across eligible metadata before slicing matches.
    // Fail explicitly on an oversized library; never claim an incomplete search.
    const found=[],seen=new Set();let complete=false;
    for(let start=0;start<50000;start+=500){
      const batch=await select("platform_assets",{...query,order:"id.asc",limit:"500",offset:String(start)});
      let candidates=batch.filter(row=>readableAsset(row,session)).map(normalizeAsset);
      if(input.workspace===true)candidates=await enrichInventoryAssetLinks(candidates);
      for(const asset of candidates){
        if(seen.has(asset.id))throw new Error("ASSET_SEARCH_CHANGED_RELOAD");
        seen.add(asset.id);
        if(assetSearchMatches(asset,search))found.push(asset);
      }
      if(batch.length<500){complete=true;break;}
    }
    if(!complete)throw new Error("ASSET_SEARCH_LIMIT");
    found.sort((a,b)=>a.displayName.localeCompare(b.displayName,undefined,{numeric:true})||a.id.localeCompare(b.id));
    total=found.length;rows=found.slice(offset,offset+pageSize);hasMore=offset+rows.length<total;
  }else{
    rows=(await select("platform_assets",query)).filter(row=>readableAsset(row,session)).map(normalizeAsset);
    hasMore=rows.length===pageSize;total=rows.length;
    if(input.workspace===true)rows=await enrichInventoryAssetLinks(rows);
  }
  const counts=new Map();
  rows.forEach(a=>{
    const key=a.sha256?`SHA:${a.sha256}`:(a.legacyEtag&&a.sizeBytes?`LEG:${a.legacyEtag}:${a.sizeBytes}`:"");
    if(key)counts.set(key,(counts.get(key)||0)+1);
  });
  rows=rows.map(a=>{
    const key=a.sha256?`SHA:${a.sha256}`:(a.legacyEtag&&a.sizeBytes?`LEG:${a.legacyEtag}:${a.sizeBytes}`:"");
    return decorateAsset({...a,duplicateCount:key?counts.get(key)||1:1,isKnownDuplicate:key?(counts.get(key)||1)>1:false});
  });
  // A context is a recommendation only. It never excludes an eligible asset.
  if(input.workspace===true&&isUuid(input.contextRecordId)){
    const usage=await select("platform_asset_usages",{select:"asset_id",system:qeq("Inventory Control"),record_id:qeq(input.contextRecordId),active:"eq.true",order:"id.asc",limit:"1000"});
    const linked=new Set(usage.map(u=>u.asset_id));
    rows=rows.map(a=>({...a,relatedToRecord:linked.has(a.id)}));
  }
  const roots=[...new Set(rows.map(a=>a.libraryRoot).filter(Boolean))].sort();
  const folders=[...new Set(rows.map(a=>`${a.libraryRoot}\u0000${a.libraryFolder}`))]
    .map(v=>{const [root,folder]=v.split("\u0000");return{root,folder}})
    .sort((a,b)=>`${a.root}/${a.folder}`.localeCompare(`${b.root}/${b.folder}`));
  return{ok:true,version:ASSET_CORE_VERSION,assets:rows,roots,folders,total,hasMore,nextOffset:hasMore?offset+pageSize:null,
    ...(input.workspace===true?{organization:{canWrite:canWriteAssets(session),roots:[...LIBRARY_ROOTS].sort(),metadataEditing:true}}:{})};
}

// Existing usage register is evidence of references, not a complete guarantee
// that no legacy URL is in use. Never disclose arbitrary usage payloads.
export async function getAssetDetailsCore(input={}){
  const session=await requireAssetAccess();
  const id=clean(input.assetId,80);if(!isUuid(id))throw new Error("ASSET_ID_INVALID");
  const row=await readAsset(id,session);
  const allowed=canWriteAssets(session);
  const usages=allowed?await select("platform_asset_usages",{select:"id,system,record_type,usage_role,field_name,updated_at",asset_id:qeq(id),active:"eq.true",order:"id.asc",limit:"251"}):[];
  return{ok:true,asset:decorateAsset(normalizeAsset(row)),usageVisible:allowed,usages:usages.slice(0,250),usageTruncated:usages.length>250};
}
export async function checkAssetDuplicateCore(input={}){
  const session=await requireAssetAccess();
  const sha256=lower(input.sha256,80);
  const exact=await exactShaMatches(session,sha256);
  const possible=exact.length?[]:await possibleLegacyMatches(session,{
    sizeBytes:Number(input.sizeBytes||0),
    mimeType:input.mimeType,
    originalName:input.originalName
  });
  return{ok:true,exactDuplicates:exact,possibleLegacyDuplicates:possible};
}

// Organize the shared library without changing the physical object URL. Other
// systems can retain that URL independently of the platform_assets row.
function locationPatch(input){
  const libraryRoot=upper(input.libraryRoot,180),libraryFolder=clean(input.libraryFolder,240);
  const librarySubfolder=clean(input.librarySubfolder,500);
  if(!LIBRARY_ROOTS.has(libraryRoot))throw new Error("ASSET_LIBRARY_ROOT_INVALID");
  if(!libraryFolder)throw new Error("ASSET_FOLDER_REQUIRED");
  const parts=librarySubfolder?librarySubfolder.split("/").map(part=>part.trim()):[];
  if(/[\\/\x00-\x1f]/.test(libraryFolder)||[".",".."].includes(libraryFolder)||parts.some(part=>!part||part==='.'||part==='..'||/[\\\x00-\x1f]/.test(part)))throw new Error("ASSET_FOLDER_INVALID");
  const sub=parts.join(" / ");
  if(sub.length>500)throw new Error("ASSET_FOLDER_INVALID");
  return {library_root:libraryRoot,library_folder:libraryFolder,library_subfolder:sub||null,
    folder_path:[libraryRoot,libraryFolder,sub].filter(Boolean).join(" / ")};
}
async function organizeAsset(input,session,location){
  const id=clean(input.assetId,80);
  if(!isUuid(id))throw new Error("ASSET_ID_INVALID");
  const current=await readAsset(id,session);
  if(!input.expectedUpdatedAt||String(current.updated_at||"")!==String(input.expectedUpdatedAt))throw new Error("ASSET_CHANGED_RELOAD");
  const changes={...location};
  if(input.displayName!==undefined){
    const name=clean(input.displayName,300);
    if(!name)throw new Error("ASSET_NAME_REQUIRED");
    changes.display_name=name;
  }
  // Metadata only; storage identity, visibility, source and file hashes cannot
  // be changed by either employee application.
  const meta=obj(input.metadata);
  if(Object.hasOwn(meta,"studio")){
    if(!publicAssetUrl(current)||current.asset_type!=="IMAGE")throw new Error("ASSET_NOT_FOUND");
    const data=studioMetadata(meta.studio);
    if(current.studio_metadata?.previous&&current.studio_metadata.previous!==data.previous)throw new Error("ASSET_VERSION_INVALID");
    await validateStudioVersion(id,data,session);
    changes.studio_metadata=data;
  }
  for(const [key,column,max] of [["category","category",180],["altText","alt_text",1000],["caption","caption",3000],["credit","credit",2000]]){
    if(Object.hasOwn(meta,key))changes[column]=clean(meta[key],max)||null;
  }
  if(Object.hasOwn(meta,"widthPx")||Object.hasOwn(meta,"heightPx")){
    const w=Number(meta.widthPx),h=Number(meta.heightPx);
    if(current.asset_type!=="IMAGE"||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>100000||h>100000)throw new Error("ASSET_DIMENSIONS_INVALID");
    changes.width_px=w;changes.height_px=h;
  }
  if(Object.hasOwn(meta,"tags")){
    if(!Array.isArray(meta.tags)||meta.tags.length>100)throw new Error("ASSET_TAGS_INVALID");
    changes.tags=uniqueStrings(meta.tags).slice(0,100);
  }
  if(!Object.keys(changes).length)throw new Error("ASSET_CHANGES_REQUIRED");
  const rows=await restRequest({table:"platform_assets",method:"PATCH",query:{id:qeq(id),updated_at:qeq(current.updated_at),status:"eq.ACTIVE",...libraryScope(session)},prefer:"return=representation",body:{
    ...changes,updated_by_agent_user_id:actorId(session),updated_at:new Date().toISOString()
  }});
  if(!Array.isArray(rows)||!rows[0])throw new Error("ASSET_CHANGED_RELOAD");
  return {ok:true,asset:decorateAsset(normalizeAsset(rows[0]))};
}
export async function organizeAssetCore(input={}){
  const session=await requireAssetAccess({write:true});
  return organizeAsset(input,session,input.libraryRoot!==undefined?locationPatch(input):null);
}

const ORGANIZE_ROW_ERRORS=new Set(["ASSET_ID_INVALID","ASSET_NOT_FOUND","ASSET_CHANGED_RELOAD","ASSET_NAME_REQUIRED","ASSET_TAGS_INVALID","ASSET_DIMENSIONS_INVALID","ASSET_CHANGES_REQUIRED"]);
export async function organizeAssetsCore(input={}){
  const session=await requireAssetAccess({write:true});
  const items=arr(input.assets).map(obj);
  if(!items.length||items.length>24||new Set(items.map(item=>clean(item.assetId,80).toLowerCase())).size!==items.length){
    throw new Error("ASSET_SELECTION_INVALID");
  }
  if(!input.location&&!items.every(item=>item.displayName!==undefined||Object.keys(obj(item.metadata)).length))throw new Error("ASSET_CHANGES_REQUIRED");
  const location=input.location?locationPatch(obj(input.location)):null;
  const assets=[],failures=[];
  for(let i=0;i<items.length;i+=4){
    const batch=items.slice(i,i+4);
    const results=await Promise.allSettled(batch.map(item=>organizeAsset(item,session,location)));
    results.forEach((result,index)=>{
      if(result.status==="fulfilled"){assets.push(result.value.asset);return;}
      const code=String(result.reason?.message||"");
      failures.push({assetId:clean(batch[index].assetId,80),code:ORGANIZE_ROW_ERRORS.has(code)?code:"ASSET_UPDATE_FAILED"});
    });
  }
  return {ok:true,assets,failures};
}

export async function prepareAssetUploadCore(input={}){
  const session=await requireAssetAccess({write:true});
  const file=obj(input.file);
  const visibility=upper(input.visibility||"PUBLIC",20);
  if(!["PUBLIC","PRIVATE"].includes(visibility))throw new Error("ASSET_VISIBILITY_INVALID");
  if(visibility==="PRIVATE"&&!actorId(session))throw new Error("ASSET_WRITE_ACCESS_DENIED");

  const originalName=clean(file.name||input.originalName,300);
  const mimeType=lower(file.type||input.mimeType,180);
  const sizeBytes=Number(file.size||input.sizeBytes||0);
  const sha256=lower(input.sha256,80);
  if(!originalName||!mimeType||!sizeBytes||!/^[a-f0-9]{64}$/.test(sha256)){
    throw new Error("ASSET_FILE_METADATA_INVALID");
  }

  const allowed=visibility==="PUBLIC"?PUBLIC_MIME:PRIVATE_MIME;
  const maxBytes=visibility==="PUBLIC"?MAX_PUBLIC_BYTES:MAX_PRIVATE_BYTES;
  if(!allowed.has(mimeType))throw new Error("ASSET_MIME_NOT_ALLOWED");
  if(sizeBytes>maxBytes)throw new Error("ASSET_FILE_TOO_LARGE");

  const exact=await exactShaMatches(session,sha256,visibility);
  if(exact.length){
    return{ok:true,duplicate:true,exactDuplicates:exact,upload:null};
  }

  const possible=await possibleLegacyMatches(session,{sizeBytes,mimeType,originalName});
  if(possible.length&&!input.allowPossibleDuplicate){
    return{ok:true,needsReview:true,possibleLegacyDuplicates:possible,upload:null};
  }

  const libraryRoot=upper(input.libraryRoot,180);
  const libraryFolder=clean(input.libraryFolder,240);
  if(!LIBRARY_ROOTS.has(libraryRoot))throw new Error("ASSET_LIBRARY_ROOT_INVALID");
  const librarySubfolder=clean(input.librarySubfolder,500);
  const category=clean(input.category,180);
  if(!libraryRoot||!libraryFolder)throw new Error("ASSET_FOLDER_REQUIRED");

  const bucket=visibility==="PUBLIC"?PUBLIC_BUCKET:PRIVATE_BUCKET;
  const storagePath=assetUploadStoragePath({libraryRoot,libraryFolder,librarySubfolder,category,mimeType,originalName,visibility});
  const signed=await storageCreateSignedUploadUrl({bucket,path:storagePath,upsert:false});
  const requestId=`ASSET-UP-${randomUUID()}`;
  const requestedAssetType=upper(input.assetType,30);
  const assetType=["IMAGE","DOCUMENT","FORM","VIDEO","AUDIO","OTHER"].includes(requestedAssetType)
    ? requestedAssetType
    : classifyAssetType(mimeType,originalName);
  const metadata={
    role:clean(input.role,120),
    contextSystem:clean(input.contextSystem||input.system,180),
    contextRecordType:clean(input.contextRecordType,120),
    contextRecordId:clean(input.contextRecordId,180),
    fieldName:clean(input.fieldName,180)
  };

  await restRequest({
    table:"platform_asset_upload_sessions",method:"POST",prefer:"return=minimal",
    body:{
      request_id:requestId,
      actor_agent_user_id:actorId(session),
      bucket,storage_path:storagePath,visibility,asset_type:assetType,
      mime_type:mimeType,original_name:originalName,
      display_name:clean(input.displayName||originalName,300),
      size_bytes:sizeBytes,sha256,library_root:libraryRoot,library_folder:libraryFolder,
      library_subfolder:librarySubfolder||null,category:category||assetType,
      brand:clean(input.brand||"SKANDI",180),system:clean(input.system||input.contextSystem||"Platform",180),
      tags:uniqueStrings(input.tags),alt_text:clean(input.altText,1000)||null,
      caption:clean(input.caption,3000)||null,credit:clean(input.credit,2000)||null,
      metadata,
      expires_at:new Date(Date.now()+2*60*60*1000).toISOString()
    }
  });

  return{
    ok:true,duplicate:false,needsReview:false,requestId,
    upload:{
      signedUrl:signed.signedUrl,token:signed.token,bucket,storagePath,
      method:"PUT",contentType:mimeType,cacheControl:visibility==="PUBLIC"?"31536000":"3600"
    },
    possibleLegacyDuplicates:possible
  };
}

export async function finalizeAssetUploadCore(input={}){
  const session=await requireAssetAccess({write:true});
  const requestId=clean(input.requestId,160);
  if(!requestId)throw new Error("ASSET_UPLOAD_REQUEST_REQUIRED");

  const upload=(await select("platform_asset_upload_sessions",{
    select:"*",request_id:qeq(requestId),actor_agent_user_id:qeq(actorId(session)),limit:"1"
  }))[0];
  if(!upload || (upload.visibility==="PRIVATE" && (!actorId(session) || upload.actor_agent_user_id!==actorId(session)))){
    throw new Error("ASSET_UPLOAD_SESSION_NOT_FOUND");
  }
  if(upload.finalized_at)throw new Error("ASSET_UPLOAD_ALREADY_FINALIZED");
  if(new Date(upload.expires_at).getTime()<Date.now())throw new Error("ASSET_UPLOAD_SESSION_EXPIRED");

  const exact=await exactShaMatches(session,upload.sha256,upload.visibility);
  if(exact.length){
    return{ok:true,duplicate:true,asset:exact[0]};
  }

  const info=await storageGetObjectInfo({bucket:upload.bucket,path:upload.storage_path});
  const authoritativeSize=Number(info?.metadata?.size??info?.metadata?.contentLength??info?.size??0);
  const authoritativeMime=lower(info?.metadata?.mimetype??info?.metadata?.contentType??upload.mime_type,180);
  if(authoritativeSize&&authoritativeSize!==Number(upload.size_bytes)){
    throw new Error("ASSET_UPLOADED_SIZE_MISMATCH");
  }
  if(authoritativeMime&&authoritativeMime!==lower(upload.mime_type,180)){
    throw new Error("ASSET_UPLOADED_MIME_MISMATCH");
  }

  const assetCode=`AST-${new Date().toISOString().slice(0,10).replaceAll("-","")}-${randomUUID().slice(0,8).toUpperCase()}`;
  const publicUrl=upload.visibility==="PUBLIC"
    ? (await storageGetPublicUrl({bucket:upload.bucket,path:upload.storage_path})).publicUrl
    : null;
  const folderPath=[upload.library_root,upload.library_folder,upload.library_subfolder].filter(Boolean).join(" / ");

  let inserted=null;
  try{
    inserted=(await restRequest({
      table:"platform_assets",method:"POST",prefer:"return=representation",
      body:{
        asset_code:assetCode,bucket:upload.bucket,storage_path:upload.storage_path,
        visibility:upload.visibility,asset_type:upload.asset_type,mime_type:upload.mime_type,
        original_name:upload.original_name,display_name:upload.display_name,
        extension:extensionOf(upload.original_name)||null,size_bytes:Number(upload.size_bytes),
        sha256:upload.sha256,legacy_etag:clean(info?.metadata?.eTag||info?.metadata?.etag,300)||null,
        library_root:upload.library_root,library_folder:upload.library_folder,
        library_subfolder:upload.library_subfolder||null,folder_path:folderPath,
        category:upload.category||null,brand:upload.brand||null,system:upload.system||null,
        tags:arr(upload.tags),alt_text:upload.alt_text||null,caption:upload.caption||null,
        credit:upload.credit||null,status:"ACTIVE",source:"SKANDI_ASSET_LIBRARY",
        public_url:publicUrl,created_by_agent_user_id:actorId(session),updated_by_agent_user_id:actorId(session)
      }
    }))?.[0];
  }catch(error){
    // Database-level unique hash guard wins concurrent races.
    const race=await exactShaMatches(session,upload.sha256,upload.visibility);
    if(race.length){
      await restRequest({
        table:"platform_asset_upload_sessions",method:"PATCH",query:{request_id:qeq(requestId)},
        body:{finalized_at:new Date().toISOString()},prefer:"return=minimal"
      });
      return{ok:true,duplicate:true,asset:race[0]};
    }
    throw error;
  }

  if(!inserted?.id)throw new Error("ASSET_REGISTRATION_FAILED");

  const meta=obj(upload.metadata);
  if(clean(meta.contextSystem)){
    await registerAssetUsageCore({
      assetId:inserted.id,system:meta.contextSystem,recordType:meta.contextRecordType,
      recordId:meta.contextRecordId,usageRole:meta.role,fieldName:meta.fieldName
    },session);
  }

  await restRequest({
    table:"platform_asset_upload_sessions",method:"PATCH",query:{request_id:qeq(requestId)},
    body:{finalized_at:new Date().toISOString()},prefer:"return=minimal"
  });

  return{ok:true,duplicate:false,asset:decorateAsset(normalizeAsset(inserted))};
}

export async function getAssetAccessUrlCore(input={}){
  const session=await requireAssetAccess();
  const row=await readAsset(clean(input.assetId,80),session);
  if(row.visibility==="PUBLIC"){
    const publicUrl=row.public_url||(await storageGetPublicUrl({bucket:row.bucket,path:row.storage_path})).publicUrl;
    return{ok:true,url:publicUrl,expiresIn:null,visibility:"PUBLIC"};
  }
  await assertPrivateUsage(row);
  const signed=await storageCreateSignedReadUrl({
    bucket:row.bucket,path:row.storage_path,expiresIn:Math.max(30,Math.min(600,Number(input.expiresIn)||600)),
    download:input.download===true
  });
  return{ok:true,url:signed.signedUrl,expiresIn:signed.expiresIn,visibility:"PRIVATE"};
}

export async function registerAssetUsageCore(input={},sessionOverride=null){
  const session=sessionOverride||await requireAssetAccess({write:true});
  const assetId=clean(input.assetId,80);
  if(!isUuid(assetId))throw new Error("ASSET_ID_INVALID");
  const system=clean(input.system,180);
  if(!system)throw new Error("ASSET_USAGE_SYSTEM_REQUIRED");

  // Only the backend upload and reservation flows supply this second argument.
  // Keep generated file registration possible without granting a library read.
  if(sessionOverride && system==="ALTEA Reservations"){
    const row=(await select("platform_assets",{select:"id,system,bucket,visibility,status",id:qeq(assetId),limit:"1"}))[0];
    if(!row || row.id!==assetId || row.status!==ACTIVE || row.system!==system ||
        row.bucket!==PRIVATE_BUCKET || row.visibility!=="PRIVATE")throw new Error("ASSET_NOT_FOUND");
  }else{
    const row=await readAsset(assetId,session);
    if(row.visibility==="PRIVATE" && (system!==row.system ||
        ["ALTEA_DOCUMENT","OPERATIONAL_MANIFEST"].includes(upper(input.recordType,120)))){
      throw new Error("ASSET_NOT_FOUND");
    }
  }

  const recordType=clean(input.recordType,120);
  const recordId=clean(input.recordId,180);
  const usageRole=clean(input.usageRole,120);
  const fieldName=clean(input.fieldName,180);

  const usageQuery={select:"*",asset_id:qeq(assetId),system:qeq(system),limit:"50"};
  let matches=await select("platform_asset_usages",usageQuery);
  const same=(row)=>
    clean(row.record_type,120)===recordType &&
    clean(row.record_id,180)===recordId &&
    clean(row.usage_role,120)===usageRole &&
    clean(row.field_name,180)===fieldName;
  const existing=matches.find(same);

  if(existing?.id){
    const updated=(await restRequest({
      table:"platform_asset_usages",method:"PATCH",query:{id:qeq(existing.id)},
      body:{active:true,updated_at:new Date().toISOString()},prefer:"return=representation"
    }))?.[0];
    return{ok:true,usage:updated||existing};
  }

  const created=(await restRequest({
    table:"platform_asset_usages",method:"POST",prefer:"return=representation",
    body:{
      asset_id:assetId,system,record_type:recordType||null,record_id:recordId||null,
      usage_role:usageRole||null,field_name:fieldName||null,active:true,
      payload:obj(input.payload),created_by_agent_user_id:actorId(session)
    }
  }))?.[0];
  return{ok:true,usage:created};
}

export async function deactivateAssetUsageCore(input={}){
  const session=await requireAssetAccess({write:true});
  const assetId=clean(input.assetId,80);
  const row=await readAsset(assetId,session);
  if(row.visibility==="PRIVATE")await assertPrivateUsage(row);
  const system=clean(input.system,180),recordType=clean(input.recordType,120),recordId=clean(input.recordId,180);
  const usageRole=clean(input.usageRole,120),fieldName=clean(input.fieldName,180);
  if(!system||!recordType||!recordId||!usageRole||!fieldName)throw new Error("ASSET_USAGE_IDENTITY_REQUIRED");
  const matches=await select("platform_asset_usages",{
    select:"id,record_type,record_id,usage_role,field_name",
    asset_id:qeq(assetId),system:qeq(system),active:"eq.true",limit:"100"
  });
  const targets=matches.filter(row=>clean(row.record_type,120)===recordType&&clean(row.record_id,180)===recordId
    &&clean(row.usage_role,120)===usageRole&&clean(row.field_name,180)===fieldName);
  for(const row of targets){
    await restRequest({table:"platform_asset_usages",method:"PATCH",query:{id:qeq(row.id)},
      body:{active:false,updated_at:new Date().toISOString()},prefer:"return=minimal"});
  }
  return{ok:true,deactivated:targets.length};
}

export async function archiveAssetCore(input={}){
  const session=await requireAssetAccess({write:true});
  const id=clean(input.assetId,80);
  const asset=await readAsset(id,session);
  if(asset.visibility==="PRIVATE")await assertPrivateUsage(asset);
  const usages=await select("platform_asset_usages",{select:"id,system,record_type,record_id,usage_role",asset_id:qeq(id),active:"eq.true",limit:"250"});
  if(usages.length&&!input.force){
    return{ok:true,blocked:true,reason:"ASSET_IN_USE",asset:normalizeAsset(asset),usages};
  }
  const archived=await restRequest({
    table:"platform_assets",method:"PATCH",query:{id:qeq(id),status:"eq.ACTIVE",...libraryScope(session)},
    body:{status:"ARCHIVED",updated_by_agent_user_id:actorId(session),updated_at:new Date().toISOString()},
    prefer:"return=representation"
  });
  if(!archived?.length)throw new Error("ASSET_CHANGED_RELOAD");
  return{ok:true,blocked:false,assetId:id};
}

// Each version keeps its own immutable file identity. A revision link is
// descriptive. It never redirects a placement or changes a public URL.
const STUDIO_KINDS=["Unverified","Photograph","Supplier artwork","Illustration","AI-generated","Render","Diagram"];
const STUDIO_RIGHTS=["Unverified","In review","Cleared","Restricted"];
function studioMetadata(value){
  const data=obj(value);
  const expiry=clean(data.expiry,32);
  if(expiry&&(!/^\d{4}-\d\d-\d\d$/.test(expiry)||!Number.isFinite(Date.parse(expiry))||
    new Date(expiry).toISOString().slice(0,10)!==expiry))throw new Error("ASSET_DATE_INVALID");
  if(data.previous&&!isUuid(data.previous))throw new Error("ASSET_ID_INVALID");
  return {
    kind:STUDIO_KINDS.includes(data.kind)?data.kind:"Unverified",
    rights:STUDIO_RIGHTS.includes(data.rights)?data.rights:"Unverified",
    expiry,scope:clean(data.scope,300),sourceLabel:clean(data.sourceLabel,300),
    previous:clean(data.previous,80),variant:clean(data.variant,80),
    visual:/^[0-9a-f]{16}$/.test(data.visual)?data.visual:""
  };
}
function publicStudioMetadata(row){
  return row.visibility==="PUBLIC"&&row.studio_metadata ? studioMetadata(row.studio_metadata) : null;
}
async function validateStudioVersion(id,newData,session){
  if(newData.rights==="Cleared"&&(!newData.scope||!newData.sourceLabel))throw new Error("ASSET_EVIDENCE_REQUIRED");
  const seen=new Set([id]);
  for(let ref=newData.previous;ref;){
    if(seen.size>=40||seen.has(ref))throw new Error("ASSET_VERSION_INVALID");
    seen.add(ref);
    const previous=await readAsset(ref,session);
    if(!publicAssetUrl(previous)||previous.asset_type!=="IMAGE")throw new Error("ASSET_VERSION_INVALID");
    ref=publicStudioMetadata(previous)?.previous;
  }
}
function preferenceView(row){
  return {revision:row?.revision||"",favorites:arr(row?.favorites).filter(isUuid),
    searches:arr(row?.searches).map(item=>({name:clean(item?.name,70),query:clean(item?.query,200),filter:clean(item?.filter,60)}))};
}
export async function assetStudioCore(input={}){
  const session=await requireAssetAccess();
  const owner=actorId(session),table="platform_asset_preferences";
  if(input.operation==="usage"){
    if(!canWriteAssets(session))throw new Error("ASSET_WRITE_ACCESS_DENIED");
    const ids=uniqueStrings(input.ids);
    if(!ids.length||ids.length>80||!ids.every(isUuid))throw new Error("ASSET_ID_INVALID");
    const rows=await select("platform_assets",{select:"id",...libraryScope(session),visibility:"eq.PUBLIC",status:"eq.ACTIVE",id:"in.("+ids.join(",")+")"});
    const usages=rows.length?await select("platform_asset_usages",{select:"asset_id",active:"eq.true",asset_id:"in.("+rows.map(x=>x.id).join(",")+")",limit:"1000"}):[];
    const known=new Set(usages.map(u=>u.asset_id));
    return {ok:true,used:[...known],checked:usages.length>=1000?[...known]:rows.map(x=>x.id)};
  }
  if(!owner)throw new Error("ASSET_AUTH_REQUIRED");
  if(input.operation==="load"){
    const rows=await select(table,{owner_id:qeq(owner),limit:"1"});
    return {ok:true,preferences:preferenceView(rows[0])};
  }
  if(input.operation!=="save"||input.revision&&!isUuid(input.revision))throw new Error("ASSET_OPERATION_INVALID");
  const values=preferenceView(input);
  if(values.searches.length>30||values.favorites.length>500)throw new Error("ASSET_LIMIT");
  const body={owner_id:owner,revision:randomUUID(),favorites:[...new Set(values.favorites)],searches:values.searches,updated_at:new Date().toISOString()};
  const rows=await restRequest({table,method:input.revision?"PATCH":"POST",
    query:input.revision?{owner_id:qeq(owner),revision:qeq(input.revision)}:{},body,prefer:"return=representation"});
  if(!rows?.[0]||rows[0].owner_id!==owner)throw new Error("ASSET_CHANGED_RELOAD");
  return {ok:true,preferences:preferenceView(rows[0])};
}
