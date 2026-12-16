import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { inspect, intakePath, bounded } from "../supabase/functions/file-control-worker/inspect.mjs";
import { scanOne } from "../supabase/maintenance/file-control-scan.mjs";

const owner=randomUUID(),id=randomUUID(),assetId=randomUUID(),targetId=randomUUID(),revisionId=randomUUID();
const data=Buffer.from("A short note"),sha256=createHash("sha256").update(data).digest("hex");
const clean={id,duplicate_of:null,owner_agent_user_id:owner,object_path:owner+"/"+id,state:"FILED",bytes:data.length,original_name:"a.txt",
 display_name:"a.txt",sha256,expected_sha256:sha256,classification:{restricted:false,mimeType:"text/plain"},
 revision:5,scanned_at:"2026-01-01",created_at:"2026-01-01",scan_engine:"fixture"};
const env={SUPABASE_URL:"https://fixture.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"fixture",FILE_CONTROL_WORKER_TOKEN:"t".repeat(36)};
const signed=env.SUPABASE_URL+"/storage/v1/object/sign/private/file";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const backend=(name,dependencies,exports)=>{
 const code=source("src/backend/SKANDI_CORE/"+name+".js").replace(/^import\b[\s\S]*?;/gm,"").replace(/^export /gm,"");
 return Function(...Object.keys(dependencies),code+"\nreturn {"+exports+"};")(...Object.values(dependencies));
};
function fixture(extra={},row={...clean}){
 const calls=[];
 const {fileControlCore}=backend("fileControl",{
  getStaffPortalSessionCore:async()=>({loggedIn:true,authorized:true,isSystemAdmin:true,profile:{id:owner}}),
  randomUUID:()=>id,restRequest:async req=>{
   calls.push(req);
   if(req.method==="POST")return [{...req.body,state:"UPLOADING",revision:1}];
   assert.equal(req.query.owner_agent_user_id,"eq."+owner);
   if(req.method==="PATCH"){
    assert.equal(req.query.id,"eq."+id);
    assert.equal(req.query.revision,"eq."+row.revision);
    assert.equal(req.query.state,"eq."+row.state);
    row={...row,...req.body,revision:row.revision+1};
   }
   return [row];
  },...extra
 },"fileControlCore");
 return {calls,run:(action,input={})=>fileControlCore(action,{id,revision:5,...input}),row:()=>row};
}

test("quarantine checks actual file formats and complete bounded text without returning contents",async()=>{
 assert.equal(inspect("notes.txt",data,sha256).mimeType,"text/plain");
 assert.equal(inspect("notes.pdf",Buffer.from("%PDF-1.7\n%%EOF"),sha256).mimeType,"application/pdf");
 for(const [name,value] of [["a.png",data],["a.zip",data],["a.csv",Buffer.from("x\0")],["a.pdf",data],
   ["a.txt",Buffer.alloc(262145,65)],["a.txt",Buffer.from("api_key=hiddenValue")],["a.txt",Buffer.from([0xfe])],
   ["a.txt",Buffer.from("<html>")],["passport.jpg",Buffer.from([255,216,255,255,217])],["tool.js.txt",data]]){
  const classification=inspect(name,value,sha256);
  assert.equal(classification.restricted,true,name);
  assert(!JSON.stringify(classification).includes("hiddenValue"));
 }
 assert.throws(()=>intakePath({...clean,object_path:"../wrong"}));
 await assert.rejects(bounded(new Response(new Uint8Array(16777217))),/TOO_LARGE/);
});

test("Edge worker rejects wrong token, verifies stored bytes and binds finish to lease",async()=>{
 const code=stripTypeScriptTypes(source("supabase/functions/file-control-worker/index.ts").replace(/^import .*$/m,""));
 const calls=[];let handler;
 const request=async(url,options)=>{
  calls.push([url,options]);assert.equal(options.redirect,"error");
  if(url.endsWith("/file_control_claim"))return Response.json([{...clean,lease_token:"lease"}]);
  if(url.endsWith("/file_control_finish"))return Response.json(true);
  assert.equal(url,env.SUPABASE_URL+intakePath(clean));return new Response(data);
 };
 Function("Deno","fetch","inspect","intakePath","bounded",code)({env:{get:k=>env[k]},serve:fn=>{handler=fn;}},request,inspect,intakePath,bounded);
 const send=token=>handler(new Request("https://fixture.test",{method:"POST",headers:{"x-file-control-worker-token":token}}));
 assert.equal((await send("wrong")).status,403);assert.equal(calls.length,0);
 assert.equal((await send(env.FILE_CONTROL_WORKER_TOKEN)).status,200);
 const body=JSON.parse(calls[2][1].body);
 assert.equal(body.p_hash,sha256);assert.equal(body.p_lease,"lease");assert.equal(body.p_classification.mimeType,"text/plain");
});

test("only a definite scanner verdict on unchanged bytes submits a revision-bound result",async()=>{
 for(const [content,verdict,expected] of [[data,true,"CLEARED"],[data,false,"BLOCKED"],[data,null,null],[Buffer.from("A wrong note"),true,null]]){
  const results=[],blocked=[];
  const request=async(url,o)=>{
   if(o.method==="PATCH"){assert(url.includes("revision=eq.5&state=eq.AWAITING_SCAN"));blocked.push(JSON.parse(o.body));return new Response(null,{status:204});}
   if(url.includes("?state=eq.AWAITING_SCAN"))return Response.json([clean]);
   if(url.includes("/storage/"))return new Response(content);
   assert(url.endsWith("/rpc/file_control_scan_result"));results.push(JSON.parse(o.body));return Response.json(true);
  };
  const task=scanOne({request,scan:async()=>verdict,env});
  if(expected){
   assert.equal(await task,expected);
   assert.deepEqual(results,[{p_id:id,p_revision:5,p_hash:sha256,p_clean:verdict,p_engine:"ClamAV"}]);
  }else{
   await assert.rejects(task);assert.equal(results.length,0);
   assert.deepEqual(blocked,[content===data?{error_code:"SCAN_RETRY"}:{state:"ERROR",error_code:"SCAN_INTEGRITY"}]);
  }
 }
});

test("clean bytes cannot override a blocked original or an unverified duplicate receipt",async()=>{
 const job={...clean,duplicate_of:randomUUID(),state:"AWAITING_SCAN"};
 const saved={id,revision:6,sha256,state:"DUPLICATE"};
 for(const [row,expected] of [[saved,"CLEARED"],[{...saved,state:"RESTRICTED"},"BLOCKED"],
   [null,null],[{...saved,state:"AWAITING_SCAN"},null],[{...saved,id:randomUUID()},null],
   [{...saved,revision:7},null],[{...saved,sha256:"b".repeat(64)},null]]){
  const calls=[];
  const request=async(url,opts)=>{
   calls.push(opts.method);
   const {pathname,searchParams}=new URL(url);
   if(searchParams.has("state")){
    assert(searchParams.get("select").split(",").includes("duplicate_of"));
    return Response.json([job]);
   }
   if(pathname.startsWith("/storage/"))return new Response(data);
   if(pathname.endsWith("/rpc/file_control_scan_result"))return Response.json(true);
   assert.equal(pathname,"/rest/v1/file_control_items");
   assert.equal(searchParams.get("id"),"eq."+id);
   assert.equal(searchParams.get("revision"),"eq.6");
   return Response.json(row?[row]:[]);
  };
  const task=scanOne({request,scan:async()=>true,env});
  if(expected)assert.equal(await task,expected);
  else await assert.rejects(task,/SCAN_UNVERIFIED/);
  assert.deepEqual(calls,["GET","GET","POST","GET"]);
 }
});

test("file actions enforce administrator, owner, opaque object path, scan state and revision",async()=>{
 const denied=fixture({getStaffPortalSessionCore:async()=>({loggedIn:true,authorized:true,profile:{id:owner}})});
 await assert.rejects(denied.run("LIST"),/ACCESS_DENIED/);assert.equal(denied.calls.length,0);
 for(const override of [{owner_agent_user_id:randomUUID()},{object_path:"foreign"},{id:randomUUID()}]){
  await assert.rejects(fixture({}, {...clean,...override}).run("HISTORY"),/NOT_FOUND/);
 }
 for(const override of [{state:"RESTRICTED"},{state:"AWAITING_SCAN",scanned_at:null},{sha256:"b".repeat(64)},{classification:{restricted:true}}]){
  await assert.rejects(fixture({}, {...clean,...override}).run("DOWNLOAD"),/NOT_AVAILABLE/);
 }
 const f=fixture();
 await assert.rejects(f.run("ARCHIVE",{revision:4}),/CHANGED/);
 await assert.rejects(f.run("CORRECT",{name:"a.pdf",folder:"01_BRANDING"}),/FILENAME/);
 await assert.rejects(f.run("CORRECT",{name:"a.txt",folder:"01_BRANDING/../bad"}),/FOLDER/);
 const {item}=await f.run("CORRECT",{name:"b.txt",folder:"01_BRANDING/Sub",brand:"Example"});
 assert.equal(item.revision,6);assert.equal(item.display_name,"b.txt");
 assert.equal(item.object_path,undefined);assert.equal(item.sha256,undefined);
});

test("no signed upload without durable insert, no enqueue before size confirmation",async()=>{
 const input={name:"a.txt",bytes:data.length,sha256};
 let signedCount=0;
 const sign=async args=>{assert.equal(args.upsert,false);signedCount++;return {signedUrl:signed};};
 await assert.rejects(fixture({restRequest:async()=>[],storageCreateSignedUploadUrl:sign}).run("PREPARE",input));
 assert.equal(signedCount,0);
 const dup=await fixture({storageCreateSignedUploadUrl:sign}).run("PREPARE",input);
 assert.equal(dup.duplicate,true);assert.equal(signedCount,0);
 const created=await fixture({storageCreateSignedUploadUrl:sign},null).run("PREPARE",input);
 assert.equal(created.id,id);assert.equal(created.revision,1);assert.equal(signedCount,1);
 const f=fixture({storageGetObjectInfo:async()=>({size:1})},{...clean,state:"UPLOADING"});
 await assert.rejects(f.run("FINALIZE"),/SIZE_MISMATCH/);assert.equal(f.row().state,"UPLOADING");
});

test("explicit handoff reserves before a write, retains uncertain outcome and blocks blind retries",async()=>{
 const request={destination:"MEDIA",mode:"CREATE",confirmed:true};
 const f=fixture({prepareFileTarget:async()=>async()=>{assert.equal(f.row().state,"ROUTING");throw Error("disconnect");}});
 await assert.rejects(f.run("HANDOFF",{...request,confirmed:false}),/RESTRICTED/);
 await assert.rejects(f.run("HANDOFF",request),/CHECK_DESTINATION/);
 await assert.rejects(f.run("HANDOFF",{...request,revision:6}),/RESTRICTED/);
 assert.equal(f.row().state,"ROUTING");
 const denied=fixture({prepareFileTarget:async()=>{throw Error("permission denied");}});
 await assert.rejects(denied.run("HANDOFF",request),/PREPARATION_FAILED/);
 assert.equal(denied.row().state,"FILED");
 await assert.rejects(fixture({}, {...clean,duplicate_of:targetId}).run("HANDOFF",request),/RESTRICTED/);
});

function transfer(extra={}){
 const https={get:(url,cb)=>{
  assert.equal(url.href,signed);
  const req=new EventEmitter(),res=Readable.from([data]);res.statusCode=200;
  queueMicrotask(()=>{cb(res);res.on("close",()=>req.emit("close"));});
  return req;
 }};
 return backend("fileControlTransfer",{Buffer,createHash,https,
  getAssetDetailsCore:async()=>({asset:{id:assetId,status:"ACTIVE",mimeType:"text/plain",visibility:"PRIVATE"}}),
  getAssetAccessUrlCore:async()=>({url:signed}),storageCreateSignedReadUrl:async()=>({signedUrl:signed}),...extra
 },"verifyFileTarget,prepareFileTarget");
}
test("handoff verifies actual authorized destination bytes and requires active Inventory membership",async()=>{
 const {verifyFileTarget}=transfer();
 assert.equal((await verifyFileTarget(clean,{destination:"MEDIA",assetId})).canonical_asset_id,assetId);
 await assert.rejects(verifyFileTarget({...clean,sha256:"a".repeat(64)},{destination:"MEDIA",assetId}),/NOT_VERIFIED/);
 await assert.rejects(transfer({getAssetAccessUrlCore:async()=>({url:"https://other.test/"})}).verifyFileTarget(clean,{destination:"MEDIA",assetId}),/NOT_VERIFIED/);
 for(const active of [true,false]){
  const inv=transfer({getAssetDetailsCore:async()=>({asset:{id:assetId,status:"ACTIVE",mimeType:"text/plain",visibility:"PUBLIC"}}),
   getInventoryRecordCore:async()=>({record:{id:targetId},media:[{active,entity_id:targetId,payload:{assetId}}]})});
  const result=inv.verifyFileTarget(clean,{destination:"INVENTORY",assetId,targetId});
  if(active)assert.equal((await result).target_id,targetId);else await assert.rejects(result,/NOT_VERIFIED/);
 }
});

test("new media is private, DocuNet is draft only, both reuse canonical upload and read contracts",async()=>{
 for(const destination of ["MEDIA","DOCUNET"]){
  const bucket=destination==="MEDIA"?"skandi-private-assets":"docunet-controlled";
  const row=destination==="MEDIA"?clean:{...clean,classification:{mimeType:"application/pdf"}};
  let writes=0;
  const api=transfer({
   prepareAssetUploadCore:async args=>{assert.equal(args.visibility,"PRIVATE");return {ok:true,requestId:"upload",upload:{bucket,storagePath:"a"}};},
   finalizeAssetUploadCore:async()=>({ok:true,asset:{id:assetId}}),
   getDocuNetAdminBootstrapCore:async()=>({categories:[{active:true,title:"Company"}]}),
   createDocuNetUploadCore:async args=>({requestId:args.requestId,bucket,path:"a.pdf"}),
   finalizeDocuNetUploadCore:async()=>({ok:true,status:"DRAFT",documentId:targetId,revisionId}),
   getDocuNetAdminPreviewCore:async args=>({...args,signedUrl:signed}),
   storageUploadBase64Object:async args=>{writes++;assert.equal(args.bucket,bucket);assert.equal(args.upsert,false);assert.equal(args.dataBase64,data.toString("base64"));return {ok:true,sizeBytes:data.length};}
  });
  const write=await api.prepareFileTarget(row,{destination,category:"Company"});
  assert.equal(writes,0);const ids=await write();assert.equal(writes,1);
  assert.equal(ids.target_id,destination==="MEDIA"?assetId:targetId);
 }
});

test("removal only touches the owner's intake copy after explicit re-verification",async()=>{
 const removed=[],row={...clean,state:"LINKED",destination:"MEDIA",target_id:assetId,canonical_asset_id:assetId};
 const remove=async args=>{removed.push(args);return [{name:row.object_path}];};
 await assert.rejects(fixture({storageRemoveObjects:remove},row).run("RELEASE",{confirmed:true}),/NOT_VERIFIED/);
 assert.equal(removed.length,0);
 const f=fixture({storageRemoveObjects:remove,verifyFileTarget:async()=>({target_id:assetId})},row);
 await assert.rejects(f.run("RELEASE"),/NOT_READY/);
 assert.equal((await f.run("RELEASE",{confirmed:true})).item.state,"RELEASED");
 assert.deepEqual(removed,[{bucket:"skandi-file-control-intake",paths:[row.object_path]}]);
});
