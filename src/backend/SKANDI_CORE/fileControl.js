// Private intake. The service derives owner, paths and privileges on every request.
import { fileControlCategories, prepareFileTarget, verifyFileTarget } from "backend/SKANDI_CORE/fileControlTransfer";
import { randomUUID } from "crypto";
import { getStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";
import { restRequest,storageCreateSignedUploadUrl,storageGetObjectInfo,storageCreateSignedReadUrl,storageRemoveObjects } from "backend/SKANDI_CORE/supabaseServer";
const BUCKET="skandi-file-control-intake",TABLE="file_control_items";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH=/^[a-f0-9]{64}$/;
const eq=v=>"eq."+v;
const fields="id,original_name,display_name,folder_path,bytes,state,classification,duplicate_of,canonical_asset_id,destination,target_id,target_revision_id,scanned_at,linked_at,released_at,revision,error_code,created_at,updated_at";
const roots=new Set(["01_BRANDING","02_OPERATIONS_AND_INVENTORY","03_CORPORATE_GOVERNANCE","04_PEOPLE_AND_FINANCE","05_AVIATION_AND_OPERATIONAL_REFERENCE","06_MEDIA_AND_PRODUCT_DESIGN","07_TECH_AND_DEV","08_RELEASES_AND_PROJECT_PACKAGES","09_DATA_STORAGE_AND_ARCHIVES","10_WORKING_DRAFTS","90_REVIEW_AND_DUPLICATES","99_INBOX_AND_TRIAGE"]);
const fail=code=>{throw new Error(code)};
function name(v){const s=String(v??"").trim();if(!s||s.length>240||/[\\/\x00-\x1f\x7f]/.test(s)||s==="."||s===".."||s.startsWith(".")||/[\u202a-\u202e\u2066-\u2069]/.test(s))fail("INVALID_NAME");return s}
function path(v){const p=String(v??"").trim();const a=p.split("/");if(p.length>600||!roots.has(a[0])||a.length>10||a.some(x=>!x||x==="."||x===".."||/[\\\x00-\x1f\x7f]/.test(x)))fail("INVALID_FOLDER");return p}
async function actor(){const s=await getStaffPortalSessionCore();if(!s?.loggedIn||!s.authorized||!(s.isSystemAdmin===true||String(s.permissionPreset).toLowerCase()==="all")||!UUID.test(s.profile?.id||""))fail("FILE_CONTROL_ACCESS_DENIED");return s.profile.id}
async function own(id,owner){if(!UUID.test(String(id)))fail("INVALID_ID");const a=await restRequest({table:TABLE,query:{select:"*",id:eq(id),owner_agent_user_id:eq(owner),limit:"1"}});if(!a?.[0]||a[0].id!==id||a[0].owner_agent_user_id!==owner||a[0].object_path!==owner+"/"+id)fail("FILE_NOT_FOUND");return a[0]}
async function patch(row,body){const a=await restRequest({table:TABLE,method:"PATCH",query:{id:eq(row.id),owner_agent_user_id:eq(row.owner_agent_user_id),revision:eq(row.revision),state:eq(row.state)},body});if(!a?.[0])fail("FILE_CHANGED_RELOAD");return a[0]}
function project(row){return Object.fromEntries(fields.split(",").map(k=>[k,row[k]]))}
export async function fileControlCore(action,input={}){
 const owner=await actor();
 if(action==="CATEGORIES")return {categories:await fileControlCategories()};
 if(action==="LIST"){
   const offset=Math.max(0,Math.min(1000000,Math.floor(Number(input.offset)||0)));
   const query={select:fields,owner_agent_user_id:eq(owner),order:"created_at.desc,id.desc",limit:"100",offset:String(offset)};
   const q=String(input.query||"").normalize("NFKC").replace(/[^\p{L}\p{N} ._-]/gu," ").trim().slice(0,120);
   if(q)query.or="(display_name.ilike.*"+q+"*,original_name.ilike.*"+q+"*,folder_path.ilike.*"+q+"*,classification->>brand.ilike.*"+q+"*,classification->>category.ilike.*"+q+"*)";
   const state=String(input.state||"");
   if(["UPLOADING","QUEUED","PROCESSING","AWAITING_SCAN","REVIEW","FILED","DUPLICATE","RESTRICTED","ERROR","ARCHIVED","ROUTING","LINKED","RELEASED"].includes(state))query.state=eq(state);
   const rows=await restRequest({table:TABLE,query});
   if(!Array.isArray(rows))fail("FILE_CONTROL_REQUEST_FAILED");
   return {items:rows.map(project),roots:[...roots],nextOffset:rows?.length===100?offset+100:null};
 }
 if(action==="PREPARE"){
   const original=name(input.name),bytes=Number(input.bytes),hash=String(input.sha256||"").toLowerCase();
   if(!/\.(pdf|jpe?g|png|webp|txt|csv|tsv)$/i.test(original)||(/\.(txt|csv|tsv)$/i.test(original)&&bytes>262144))fail("INVALID_UPLOAD");
   if(!Number.isSafeInteger(bytes)||bytes<1||bytes>16777216||!HASH.test(hash))fail("INVALID_UPLOAD");
   // Skip an already verified same-owner, same-size copy. This is a client
   // fingerprint preflight, not proof of possession; never remove a local source.
   const matches=await restRequest({table:TABLE,query:{select:fields,owner_agent_user_id:eq(owner),sha256:eq(hash),bytes:eq(bytes),state:"in.(RESTRICTED,REVIEW,FILED,ARCHIVED,AWAITING_SCAN,LINKED,ROUTING,RELEASED)",order:"created_at.asc",limit:"1"}});
   if(matches?.[0])return {duplicate:true,item:project(matches[0])};
   const id=randomUUID(),objectPath=owner+"/"+id;
   const created=await restRequest({table:TABLE,method:"POST",body:{id,owner_agent_user_id:owner,object_path:objectPath,original_name:original,display_name:original,bytes,expected_sha256:hash}});
   if(created?.[0]?.id!==id||created[0].object_path!==objectPath||created[0].state!=="UPLOADING")fail("FILE_CONTROL_REQUEST_FAILED");
   const u=await storageCreateSignedUploadUrl({bucket:BUCKET,path:objectPath,upsert:false});
   return {id,revision:created[0].revision,signedUrl:u.signedUrl,contentType:"application/octet-stream"};
 }
 const row=await own(input.id,owner);
 if(action!=="HISTORY"&&Number(input.revision)!==Number(row.revision))fail("FILE_CHANGED_RELOAD");
 if(action==="FINALIZE"){
   if(row.state!=="UPLOADING")fail("FILE_CHANGED_RELOAD");
   const info=await storageGetObjectInfo({bucket:BUCKET,path:row.object_path});
   const size=Number(info?.metadata?.size??info?.metadata?.contentLength??info?.size);
   if(!Number.isFinite(size)||size!==Number(row.bytes))fail("UPLOAD_SIZE_MISMATCH");
   return {item:project(await patch(row,{state:"QUEUED"}))};
 }
 if(action==="HISTORY"){
   const events=await restRequest({table:"file_control_events",query:{select:"event,after_state,created_at",item_id:eq(row.id),owner_agent_user_id:eq(owner),order:"id.desc",limit:"100"}});
   if(!Array.isArray(events))fail("FILE_CONTROL_REQUEST_FAILED");
   return {events:events.map(({event,created_at,after_state:s})=>({event,created_at,name:s?.name,folder:s?.folder,revision:s?.revision,destination:s?.destination}))};
 }
 if(!row.scanned_at||!row.scan_engine||row.classification?.restricted!==false||row.sha256!==row.expected_sha256||!HASH.test(row.sha256||""))fail("FILE_NOT_AVAILABLE");
 if(action==="HANDOFF"){
   const {destination,mode}=input;
   const recover=row.state==="ROUTING"&&row.destination===destination&&mode==="EXISTING"&&Date.parse(row.updated_at)<Date.now()-300000;
   if(input.confirmed!==true||row.duplicate_of||(!recover&&row.state!=="FILED")||!["EXISTING","CREATE"].includes(mode)||
      !["MEDIA","DOCUNET","INVENTORY"].includes(destination)||(mode==="CREATE"&&destination==="INVENTORY"))fail("FILE_CHANGED_OR_RESTRICTED");
   let verified;
   if(mode==="EXISTING"){
     try{verified=await verifyFileTarget(row,input);}catch{fail("TARGET_NOT_VERIFIED");}
   }
   const lock=await patch(row,{state:"ROUTING",destination,reviewed_at:new Date().toISOString(),error_code:null});
   if(mode==="CREATE"){
     let write;
     try{write=await prepareFileTarget(lock,input);}
     catch(error){
       await patch(lock,{state:"FILED",destination:null,error_code:"PREPARATION_FAILED"});
       fail(error?.message==="CHECK_MEDIA_DUPLICATE"?"CHECK_MEDIA_DUPLICATE":"PREPARATION_FAILED");
     }
     // Once a write has begun, never automatically create another copy on retry.
     try{verified=await write();}catch{fail("CHECK_DESTINATION");}
   }
   return {item:project(await patch(lock,{...verified,state:"LINKED",linked_at:new Date().toISOString()}))};
 }
 if(action==="RELEASE"){
   if(row.state!=="LINKED"||input.confirmed!==true||!(Date.parse(row.created_at)<Date.now()-86400000))fail("RELEASE_NOT_READY");
   try{await verifyFileTarget(row,{destination:row.destination,targetId:row.target_id,assetId:row.canonical_asset_id,revisionId:row.target_revision_id});}
   catch{fail("TARGET_NOT_VERIFIED");}
   const removed=await storageRemoveObjects({bucket:BUCKET,paths:[row.object_path]});
   if(!Array.isArray(removed)||removed.length!==1||removed[0].name!==row.object_path)fail("RELEASE_NOT_CONFIRMED");
   return {item:project(await patch(row,{state:"RELEASED",released_at:new Date().toISOString()}))};
 }
 if(action==="DOWNLOAD"){
   if(!["REVIEW","FILED","DUPLICATE","ARCHIVED"].includes(row.state)||!HASH.test(row.sha256||""))fail("FILE_NOT_AVAILABLE");
   const u=await storageCreateSignedReadUrl({bucket:BUCKET,path:row.object_path,expiresIn:60,download:true});
   return {url:u.signedUrl+encodeURIComponent(row.display_name),expiresIn:60};
 }
 if(action==="CORRECT"||action==="RETURN"||action==="ARCHIVE"){
   if(!["REVIEW","FILED","DUPLICATE","ARCHIVED"].includes(row.state)||
      (row.state==="ARCHIVED"&&action!=="RETURN")||(row.duplicate_of&&action==="CORRECT")||
      (row.state==="DUPLICATE"&&action!=="ARCHIVE"))fail("FILE_CHANGED_OR_RESTRICTED");
   if(action==="CORRECT"){
     const newName=name(input.name),folder=path(input.folder);
     // Preserve technical filenames and actual extensions; no active repository import.
     const ext=n=>n.includes(".")?n.slice(n.lastIndexOf(".")).toLowerCase():"";
     if(ext(newName)!==ext(row.original_name)||row.classification?.preserveName===true&&newName!==row.original_name)fail("TECHNICAL_FILENAME_PROTECTED");
     const brand=String(input.brand||"").trim().slice(0,120);
     const category=String(input.category||"").trim().slice(0,120);
     return {item:project(await patch(row,{display_name:newName,folder_path:folder,state:"FILED",classification:{...row.classification,brand,category,manual:true}}))};
   }
   if(action==="RETURN")return {item:project(await patch(row,{display_name:row.original_name,folder_path:"99_INBOX_AND_TRIAGE",state:row.duplicate_of?"DUPLICATE":"REVIEW"}))};
   return {item:project(await patch(row,{state:"ARCHIVED"}))};
 }
 fail("UNKNOWN_ACTION");
}
