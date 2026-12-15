import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source = readFileSync(new URL("../src/backend/SKANDI_CORE/assets.js",import.meta.url),"utf8")
  .replace(/^import\s+[^;]+;\n/gm,"").replace(/^export /gm,"");
const owner = "11111111-1111-4111-8111-111111111111";
const assetId = "22222222-2222-4222-8222-222222222222";
const other = "33333333-3333-4333-8333-333333333333";
const sha256 = "a".repeat(64);
const load = new Function("restRequest","getStaffPortalSessionCore","storageCreateSignedReadUrl",source+
  "\nreturn {listAssetsCore,getAssetDetailsCore,getAssetAccessUrlCore,checkAssetDuplicateCore,registerAssetUsageCore,"+
  "deactivateAssetUsageCore,archiveAssetCore,organizeAssetCore,prepareAssetUploadCore,finalizeAssetUploadCore};");
function fixture(changes={}) {
  const state = {
    reads:[], writes:[], signs:[], links:[],
    session:{loggedIn:true,authorized:true,permissionKeys:["media-control"],profile:{id:owner}},
    row:{id:assetId,bucket:"skandi-private-assets",storage_path:"staff/folder/file.pdf",visibility:"PRIVATE",
      status:"ACTIVE",system:"MEDIA_CONTROL",source:"SKANDI_ASSET_LIBRARY",asset_type:"DOCUMENT",
      display_name:"Staff PDF",original_name:"staff.pdf",created_by_agent_user_id:owner,updated_at:"v1",
      public_url:"https://example.test/stale",size_bytes:500,sha256,...changes}
  };
  // Return the complete row even when the query is scoped, so a missing
  // response-side check cannot go unnoticed.
  const api=load(async req=>{
    if (req.method==="GET") {
      state.reads.push(req);
      if(req.table==="platform_assets") return [state.row];
      if(req.table==="platform_asset_usages") return state.links;
      if(req.table==="platform_asset_upload_sessions") return [state.upload];
      throw new Error("Unexpected table "+req.table);
    }
    state.writes.push(req);
    return [{...state.row,...req.body}];
  },async()=>state.session,async input=>{
    state.signs.push(input);
    return {signedUrl:"https://example.test/temporary",expiresIn:input.expiresIn};
  });
  return Object.assign(state,api);
}

test("an active library owner gets a short URL bound to stored coordinates and no persistent preview",async()=>{
  const f=fixture();
  f.links=[{system:"MEDIA_CONTROL",record_type:"MEDIA_LIBRARY"}];
  const result=await f.getAssetAccessUrlCore({assetId,bucket:"other",path:"other",expiresIn:9999});
  assert.equal(result.visibility,"PRIVATE");
  assert.deepEqual(f.signs,[{bucket:f.row.bucket,path:f.row.storage_path,expiresIn:600,download:false}]);
  const list=await f.listAssetsCore();
  assert.equal(list.assets.length,1);
  assert.equal(list.assets[0].publicUrl,"");assert.equal(list.assets[0].previewUrl,"");
  for(const q of f.reads.filter(r=>r.table==="platform_assets")){
    assert.ok(q.query.or.includes("created_by_agent_user_id.eq."+owner));
    assert.ok(q.query.or.includes("bucket.eq.skandi-private-assets"));
  }
});

test("signed-out, disabled, read-only and unidentified staff cannot sign private URLs",async()=>{
  for (const changes of [{loggedIn:false},{authorized:false},{profile:{}},{permissionKeys:[]}]) {
    const f=fixture();Object.assign(f.session,changes);
    await assert.rejects(f.getAssetAccessUrlCore({assetId}),/ASSET_(AUTH_REQUIRED|NOT_FOUND)/);
    assert.equal(f.signs.length,0);
  }
});

test("a manager cannot open another uploader's private file or access controlled storage via the library",async()=>{
  for(const changes of [{created_by_agent_user_id:other},{created_by_agent_user_id:null},{visibility:null},{status:"ARCHIVED"},
      {source:"LEGACY_STORAGE_INDEX"},{system:"Payroll"},{system:"ALTEA Reservations"},
      {bucket:"docunet-controlled"},{bucket:"internal-mail-attachments"},{bucket:"skandi-public-assets"},
      {visibility:"PUBLIC"},{visibility:"PUBLIC",bucket:"docunet-controlled"}]) {
    const f=fixture(changes);
    f.session.canManage=true;f.session.isSystemAdmin=true;
    await assert.rejects(f.getAssetAccessUrlCore({assetId,createdBy:owner,system:"MEDIA_CONTROL"}),/ASSET_NOT_FOUND/);
    assert.equal(f.signs.length,0);
    assert.equal((await f.listAssetsCore({search:"Staff"})).total,0);
    assert.equal((await f.listAssetsCore()).assets.length,0);
    await assert.rejects(f.getAssetDetailsCore({assetId}),/ASSET_NOT_FOUND/);
  }
});

test("an active controlled usage, different system or incomplete evidence vetoes signing",async()=>{
  for(const links of [[{system:"MEDIA_CONTROL",record_type:"ALTEA_DOCUMENT"}],
      [{system:"DocuNet",record_type:"REVISION"}],null,Array(251).fill({system:"MEDIA_CONTROL"})]) {
    const f=fixture();f.links=links;
    await assert.rejects(f.getAssetAccessUrlCore({assetId}),/ASSET_NOT_FOUND/);
    assert.equal(f.signs.length,0);
  }
});

test("unauthorized metadata, duplicates, writes, forced archive and made-up usage links stay unavailable",async()=>{
  const f=fixture({created_by_agent_user_id:other});
  const request={assetId,force:true,sha256,sizeBytes:500,displayName:"Rename",expectedUpdatedAt:"v1",system:"MEDIA_CONTROL"};
  const duplicates=await f.checkAssetDuplicateCore(request);
  assert.deepEqual(duplicates,{ok:true,exactDuplicates:[],possibleLegacyDuplicates:[]});
  f.row.sha256=null;
  assert.equal((await f.checkAssetDuplicateCore(request)).possibleLegacyDuplicates.length,0);
  for(const action of ["archiveAssetCore","registerAssetUsageCore","deactivateAssetUsageCore","organizeAssetCore"]){
    await assert.rejects(f[action](request),/ASSET_NOT_FOUND/);
  }
  f.upload={visibility:"PRIVATE",actor_agent_user_id:other};
  await assert.rejects(f.finalizeAssetUploadCore({requestId:"test"}),/ASSET_UPLOAD_SESSION_NOT_FOUND/);
  assert.equal(f.writes.length,0);
});

test("ALTEA can register generated files through its server session without granting library access",async()=>{
  const f=fixture({system:"ALTEA Reservations",created_by_agent_user_id:null});
  const data={assetId,system:"ALTEA Reservations",recordType:"ALTEA_DOCUMENT",recordId:other,usageRole:"INVOICE"};
  await assert.rejects(f.registerAssetUsageCore(data),/ASSET_NOT_FOUND/);
  const registered=await f.registerAssetUsageCore(data,f.session);
  assert.equal(registered.ok,true);
  assert.equal(f.writes[0].table,"platform_asset_usages");
  await assert.rejects(f.getAssetAccessUrlCore(data),/ASSET_NOT_FOUND/);
  assert.equal(f.signs.length,0);
});

test("authorized staff can still open public assets in each configured public bucket",async()=>{
  for(const bucket of ["skandi-public-assets","inventory-media","aircraft-assets","uniform-assets"]){
    const f=fixture({bucket,visibility:"PUBLIC",created_by_agent_user_id:null});
    f.session.permissionKeys=[];
    const result=await f.getAssetAccessUrlCore({assetId});
    assert.equal(result.url,f.row.public_url);assert.equal(result.expiresIn,null);
    assert.equal(f.signs.length,0);
  }
});

test("upload deduplication cannot substitute a public link for a private request",async()=>{
  const f=fixture({bucket:"skandi-public-assets",visibility:"PUBLIC"});
  const file={name:"report.pdf",type:"application/pdf",size:500};
  await assert.rejects(f.prepareAssetUploadCore({sha256,visibility:"PRIVATE",file}),/VISIBILITY_MISMATCH/);
  const publicResult=await f.prepareAssetUploadCore({sha256,visibility:"PUBLIC",file});
  assert.equal(publicResult.duplicate,true);
  assert.equal(publicResult.exactDuplicates[0].id,assetId);
  assert.equal(f.writes.length,0);
});
