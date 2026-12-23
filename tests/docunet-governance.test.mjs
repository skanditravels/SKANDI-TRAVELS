import { pdfFixture, objectUrl } from "./helpers/docunet-pdf.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";

const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const source=read("src/backend/SKANDI_CORE/docuNet.js");
const functions=[...source.matchAll(/export async function (\w+)Core\(/g)].map(m=>m[1]);
function load(code,bindings,expression){
  return new Function(...Object.keys(bindings),code.replace(/^import\b[\s\S]*?;/gm,"").replace(/^export /gm,"")+
    "\nreturn "+expression)(...Object.values(bindings));
}
const bucket="docunet-controlled", uri=path=>"supabase://"+bucket+"/"+path;
const meta={title:"Field manual",owner:"Operations",category:"Operations",documentCode:"MAN-1",
  revision:"1.0",publishStatus:"PUBLISHED",services:["ALL"],markets:["ALL"],audiences:["ALL"],requiresAcknowledgement:true};
const eq=(value,filter)=>{
  if(filter==="is.null")return value==null;
  if(filter==="not.is.null")return value!=null;
  if(filter.startsWith("eq."))return String(value)===filter.slice(3);
  if(filter.startsWith("gt."))return value>filter.slice(3);
  if(filter.startsWith("in.("))return filter.slice(4,-1).replaceAll('"','').split(",").includes(value);
  throw new Error("Unexpected filter "+filter);
};
function fixture(pdf){
  const session={profile:{skId:"AA1111",id:"staff",departmentId:"DEPT-ABC",baseCode:"EXAMPLE"},
    apps:[{id:"docunet-viewer"},{id:"docunet-admin"}]};
  const db={docunet_categories:[{id:"c",title:"Operations",active:true}],org_departments:[],org_bases:[],
    docunet_upload_sessions:[],docunet_documents:[],docunet_revisions:[],docunet_receipts:[],
    legal_policies:[],legal_policy_revisions:[],document_templates:[],document_attachments:[],
    document_definitions:[],docunet_audit_events:[]};
  const files=[],writes=[],signs=[];
  function add(name){
    const f={id:"id-"+name,name,metadata:{size:pdf?.bytes.length??900,mimetype:"application/pdf",eTag:"stamp-"+name}};
    files.push(f);return f;
  }
  add("manual.pdf");
  const hooks={pages:7};
  const restRequest=async ({table,method="GET",query={},body})=>{
    const rows=db[table];assert.ok(rows,table);
    if(method!=="GET")writes.push({table,method,body});
    if(method==="POST"){
      const row={id:table+"-"+(rows.length+1),...structuredClone(body)};
      rows.push(row);return [structuredClone(row)];
    }
    const offset=query.offset||0;
    const matches=rows.filter(r=>Object.entries(query).every(([key,filter])=>
      ["order","limit","offset","select"].includes(key)||eq(key.split("->>").reduce((v,k)=>v?.[k],r),filter)
    )).slice(offset,offset+(query.limit||1000));
    if(method==="PATCH"){
      if(hooks.block===table)return [];
      matches.forEach(r=>Object.assign(r,structuredClone(body)));
    }
    if(table==="legal_policy_revisions"&&query.select.includes("current:"))return matches.map(r=>({
      current:r.snapshot?.pdf_file_url,prior:r.previous_snapshot?.pdf_file_url}));
    if(table==="document_definitions"&&query.select?.includes("settings->>source"))return matches.map(({settings,...r})=>({...r,source:settings?.source}));
    return structuredClone(matches);
  };
  const api=load(source,{restRequest,requireStaffPortalSessionCore:async()=>session,
    storageListObjects:async()=>files,
    storageGetObjectInfo:async({path})=>{
      const file=files.find(f=>f.name===path);
      if(!file||hooks.legacy)return file;
      // GET /object/info returns system facts at the top level. Only /object/list nests them.
      const {size,mimetype,eTag}=file.metadata;
      const info={id:file.id,name:path,bucket_id:bucket,size,content_type:mimetype,etag:eTag,metadata:null};
      return hooks.info?hooks.info(info):info;
    },
    storageCreateSignedReadUrl:async({path})=>{signs.push(path);return {signedUrl:objectUrl(path)};},
    storageCreateSignedUploadUrl:async()=>({signedUrl:"https://example.test/upload"}),
    inspectDocuNetPdf:pdf?.verify??(async()=>{
      if(hooks.error)throw hooks.error;
      return {pageCount:hooks.pages,sha256:"a".repeat(64),pdfVersion:"1.7"};
    })},
    "({"+functions.map(name=>name+":"+name+"Core").join(",")+"})");
  const register=async (options={},path="manual.pdf")=>{
    const file=(await api.listDocuNetStorage()).files.find(f=>f.path===path);
    return api.registerDocuNetStoredPdf({...file,metadata:{...meta,...options}});
  };
  const current=()=>({documentId:db.docunet_documents[0].id,expectedUpdatedAt:db.docunet_documents[0].updated_at,
    expectedRevisionId:db.docunet_documents[0].current_revision_id});
  const publish=revisionId=>api.setDocuNetDocumentStatus({...current(),revisionId,publishStatus:"PUBLISHED"});
  return {api,session,db,hooks,add,writes,signs,register,current,publish};
}

test("storage review protects live policies, both history snapshots, active uploads, attachments and templates",async()=>{
  const {api,add,db,writes,signs,register}=fixture();
  const names=["live.pdf","snapshot.pdf","older.pdf","pending.pdf","attached.pdf","template.pdf"];
  names.forEach(add);
  db.legal_policies.push({pdf_file_url:uri(names[0])});
  db.legal_policy_revisions.push({snapshot:{pdf_file_url:uri(names[1])},previous_snapshot:{pdf_file_url:uri(names[2])}});
  db.docunet_upload_sessions.push({storage_bucket:bucket,storage_path:names[3],expires_at:"2099-01-01"});
  db.document_attachments.push({storage_key:bucket+"/"+names[4]});
  db.document_templates.push({file_url:uri(names[5])});
  const {files}=await api.listDocuNetStorage();
  assert.deepEqual(files.filter(f=>f.canRegister).map(f=>f.name),["manual.pdf"]);
  assert.equal(files.filter(f=>f.reference==="Legal policy history").length,2);
  for(const path of names){
    await assert.rejects(register({},path),/REFERENCED/);
    await assert.rejects(api.deleteDocuNetUnregisteredStorageObject({path}),/REFERENCED/);
    await assert.rejects(api.renameDocuNetStorageObject({path,destinationPath:"new.pdf"}),/REFERENCED/);
    await assert.rejects(api.renameDocuNetStorageObject({path:"manual.pdf",destinationPath:path}),/REFERENCED/);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(signs,[]);
});

test("register and metadata always preserve draft status, verified pages, and inactive definition until release",async()=>{
  const {api,db,register,publish,current}=fixture();
  const draft=await register();
  assert.equal(draft.status,"DRAFT");
  assert.equal(db.docunet_documents[0].publish_status,"DRAFT");
  assert.equal(db.docunet_revisions[0].revision_status,"DRAFT");
  assert.equal(db.document_definitions[0].active,false);
  await api.saveDocuNetMetadata({...meta,...current(),pageCount:999});
  assert.equal(db.docunet_documents[0].page_count,7);
  assert.deepEqual((await api.getDocuNetViewerBootstrap()).documents,[]);
  await assert.rejects(api.getDocuNetDocumentAccess(draft),/UNAVAILABLE/);
  await api.getDocuNetAdminPreview(draft);
  assert.equal(db.docunet_receipts.length,0);
  await publish();
  assert.equal((await api.getDocuNetViewerBootstrap()).documents[0].revisionId,draft.revisionId);
  await api.setDocuNetDocumentStatus({...current(),publishStatus:"ARCHIVED"});
  await assert.rejects(publish(),/DRAFT_REQUIRED/);
  await api.setDocuNetDocumentStatus({...current(),publishStatus:"DRAFT"});
  assert.equal(db.docunet_revisions[0].revision_status,"DRAFT");
  assert.equal(db.document_definitions[0].active,false);
});

test("changed file, unverified pages, invalid scope and another owner's code all fail before writes",async()=>{
  const {api,db,hooks,register,writes}=fixture();
  await assert.rejects(api.registerDocuNetStoredPdf({path:"manual.pdf",objectStamp:"old",metadata:meta}),/CHANGED_REFRESH/);
  hooks.error=Error("DOCUNET_PDF_SOURCE_FAILED");
  await assert.rejects(register(),{message:"DOCUNET_PDF_SOURCE_FAILED"});
  hooks.error=null;
  hooks.pages=0;await assert.rejects(register(),/PAGE_COUNT/);
  hooks.pages=1;await assert.rejects(register({markets:[]}),/SCOPE_REQUIRED/);
  await assert.rejects(register({audiences:["ALL","DEPT-ABC"]}),/SCOPE_REQUIRED/);
  await assert.rejects(register({category:"unknown"}),/CATEGORY_REQUIRED/);
  db.document_definitions.push({id:"booking",generation_mode:"AUTO",code:"MAN-1",active:true});
  await assert.rejects(register(),/MANAGED_ELSEWHERE/);
  assert.deepEqual(writes,[]);
});

test("replacements are staged, superseded receipts never carry forward, stale changes and duplicates fail",async()=>{
  const {api,db,add,register,current,publish}=fixture();
  const old=await register();await publish();
  const first=await api.getDocuNetDocumentAccess(old);
  await api.acknowledgeDocuNetDocument(first);
  const original=structuredClone(db.docunet_documents[0]),prior=current();
  add("next.pdf");
  await assert.rejects(register({...prior,title:"Duplicate"},"next.pdf"),/REVISION_ALREADY_EXISTS/);
  const draft=await register({...prior,revision:"2.0",title:"Do not change",markets:["OTHER"]},"next.pdf");
  assert.equal(draft.staged,true);assert.deepEqual(db.docunet_documents[0],original);
  assert.equal((await api.getDocuNetRevisionHistory(prior)).revisions.length,2);
  assert.equal((await api.getDocuNetViewerBootstrap()).documents[0].revision,"1.0");
  await assert.rejects(api.getDocuNetDocumentAccess(draft),/REVISION_CHANGED/);
  await publish(draft.revisionId);
  assert.equal(db.docunet_revisions[0].revision_status,"SUPERSEDED");
  assert.equal((await api.getDocuNetViewerBootstrap()).documents[0].acknowledgedAt,null);
  await assert.rejects(api.saveDocuNetMetadata({...meta,...prior}),/DOCUMENT_CHANGED/);
  await assert.rejects(api.acknowledgeDocuNetDocument(old),/REVISION_CHANGED/);
  await assert.rejects(api.acknowledgeDocuNetDocument(draft),/VIEW_REQUIRED/);
  const view=await api.getDocuNetDocumentAccess(draft);
  const ack=await api.acknowledgeDocuNetDocument({...view,revision:"tampered"});
  assert.deepEqual(ack,await api.acknowledgeDocuNetDocument(view));
  assert.deepEqual(db.docunet_receipts.map(r=>r.acknowledgement_revision),["1.0","2.0"]);
  assert.equal(db.docunet_audit_events.filter(e=>e.event_type==="DOCUNET_ACKNOWLEDGED").length,2);
});

test("viewer checks current file, staff assignment and definition again on open and acknowledgement",async()=>{
  const {api,session,db,signs,register,publish}=fixture();
  const draft=await register({audiences:["DEPT-ABC"],markets:["EXAMPLE"]});await publish();
  session.apps=[{id:"docunet-viewer"}];
  await assert.rejects(api.getDocuNetRevisionHistory(draft),/ADMIN_ACCESS/);
  await assert.rejects(api.listDocuNetStorage(),/ADMIN_ACCESS/);
  const viewed=await api.getDocuNetDocumentAccess(draft),before=signs.length;
  for(const [obj,key,value] of [[session.profile,"baseCode","OTHER"],[session.profile,"departmentId",undefined],
    [db.docunet_documents[0],"services",["TRANSFERS"]],[db.docunet_revisions[0],"revision_status","ARCHIVED"],
    [db.docunet_revisions[0],"storage_bucket","other"],[db.docunet_revisions[0],"document_id","wrong"],
    [db.document_definitions[0],"docunet_available",false],[db.document_definitions[0],"active",false],
    [db.docunet_documents[0],"current_revision_id",null]]){
    const old=obj[key];obj[key]=value;
    assert.equal((await api.getDocuNetViewerBootstrap()).documents.length,0);
    await assert.rejects(api.getDocuNetDocumentAccess(draft),/UNAVAILABLE|NOT_FOUND/);
    await assert.rejects(api.acknowledgeDocuNetDocument(viewed),/UNAVAILABLE|NOT_FOUND/);
    obj[key]=old;
  }
  assert.equal(signs.length,before);
  assert.equal(db.docunet_receipts[0].acknowledged_at,undefined);
});

test("signed uploads are single-use, time limited and cannot publish even when requested",async()=>{
  const {api,db,add}=fixture();
  const request={requestId:"new-pdf",metadata:meta,file:{type:"application/pdf",size:900,name:"new.pdf"}};
  const {path}=await api.createDocuNetUpload(request);
  add(path);
  const session=db.docunet_upload_sessions[0];
  session.expires_at="2000-01-01";await assert.rejects(api.finalizeDocuNetUpload(request),/SESSION_EXPIRED/);
  session.expires_at="2099-01-01";
  assert.equal((await api.finalizeDocuNetUpload(request)).status,"DRAFT");
  assert.ok(session.completed_at);
  await assert.rejects(api.finalizeDocuNetUpload(request),/ALREADY_FINALIZED/);
  assert.deepEqual((await api.getDocuNetViewerBootstrap()).documents,[]);
});

test("direct registration verifies real pages twice and detects a same-size substitution",async()=>{
  const pdf=await pdfFixture(3,false);
  const {register,publish,db,api}=fixture(pdf);
  const draft=await register({pageCount:500,checksum:"ignored"});
  assert.equal(draft.pageCount,3);
  assert.equal(draft.pdfValidation.provider,"PDF_LIB");
  assert.match(db.docunet_revisions[0].checksum_sha256,/^[0-9a-f]{64}$/);
  const original=pdf.bytes;
  pdf.bytes=Buffer.from(original);
  pdf.bytes[7]=54;
  await assert.rejects(publish(draft.revisionId),/DOCUNET_STORAGE_CHANGED_REFRESH/);
  assert.equal(db.docunet_revisions[0].revision_status,"DRAFT");
  assert.equal(db.document_definitions[0].active,false);
  assert.deepEqual((await api.getDocuNetViewerBootstrap()).documents,[]);
  pdf.bytes=original;
  const result=await publish(draft.revisionId);
  assert.equal(result.document.revisionStatus,"PUBLISHED");
  assert.equal(db.docunet_documents[0].page_count,3);
  assert.equal(pdf.reads.length,3);
});

test("a direct PDF upload verifies in the private draft and again on scheduled publication",async()=>{
  const pdf=await pdfFixture(2);
  const {api,db,session,add,current}=fixture(pdf);
  const request={requestId:"pdf-test",metadata:meta,file:{type:"application/pdf",size:pdf.bytes.length,name:"new.pdf"}};
  const {path}=await api.createDocuNetUpload(request);
  add(path);
  const draft=await api.finalizeDocuNetUpload(request);
  assert.equal(draft.pageCount,2);
  assert.equal(draft.status,"DRAFT");
  assert.deepEqual((await api.getDocuNetViewerBootstrap()).documents,[]);
  await api.publishScheduledDocuNet({...current(),revisionId:draft.revisionId},{...session,authorized:true});
  assert.equal((await api.getDocuNetViewerBootstrap()).documents[0].revisionId,draft.revisionId);
  assert.equal(pdf.reads.length,2);
  assert.equal(db.docunet_revisions.length,1);
});

test("incomplete, empty, inaccessible and mislabeled PDFs fail before registration",async()=>{
  const file=await pdfFixture(), empty=await pdfFixture(0);
  for(const [options,code] of [
    [{bytes:Buffer.from("%PDF-1.7\\nnot a document\\n%%EOF")},"PDF_INVALID"],
    [{bytes:file.bytes.subarray(0,-18)},"PDF_INVALID"],
    [{bytes:empty.bytes},"PAGE_COUNT_UNVERIFIED"],
    [{type:"text/html"},"PDF_SOURCE_FAILED"],
    [{status:403},"PDF_SOURCE_FAILED"],
    [{abort:true},"PDF_SOURCE_FAILED"]
  ]){
    const pdf=Object.assign(await pdfFixture(),options);
    const {register,writes}=fixture(pdf);
    await assert.rejects(register(),new RegExp("DOCUNET_.*"+code));
    assert.deepEqual(writes,[]);
  }
  const {register,writes}=fixture(file);
  file.bytes=file.bytes.subarray(0,-1);
  await assert.rejects(register(),/STORAGE_CHANGED_REFRESH/);
  assert.deepEqual(writes,[]);
});

test("storage info uses authoritative type, size and ETag even when user metadata claims a PDF",async()=>{
  const {hooks,register,writes,signs}=fixture();
  const metadata={mimetype:"application/pdf",size:900,eTag:"stamp-manual.pdf"};
  for(const content_type of ["text/plain",null,""]){
    hooks.info=info=>({...info,content_type,metadata});
    await assert.rejects(register(),/STORAGE_EXPECTED_PDF/);
  }
  for(const size of [null,0,[900],true,1.5,50*1024*1024+1]){
    hooks.info=info=>({...info,size,metadata});
    await assert.rejects(register(),/VALID_PDF_REQUIRED/);
  }
  hooks.info=info=>({...info,size:901,metadata});
  await assert.rejects(register(),/STORAGE_CHANGED_REFRESH/);
  assert.deepEqual(signs,[]);
  let reads=0;
  hooks.info=info=>({...info,etag:++reads===1?info.etag:"changed",metadata});
  await assert.rejects(register(),/STORAGE_CHANGED_REFRESH/);
  assert.equal(reads,2);
  assert.deepEqual(writes,[]);
});

test("legacy nested system metadata still registers, and a replaced file cannot be published",async()=>{
  const {hooks,register,publish,db}=fixture();
  hooks.legacy=true;
  const draft=await register();
  hooks.legacy=false;
  hooks.info=info=>({...info,size:901});
  await assert.rejects(publish(draft.revisionId),/STORAGE_CHANGED_REFRESH/);
  assert.equal(db.docunet_revisions[0].revision_status,"DRAFT");
  assert.equal(db.document_definitions[0].active,false);
});

test("a lost compare-and-set or definition conflict cannot expose an incomplete release",async()=>{
  const {api,db,hooks,register,publish}=fixture();
  await register();hooks.block="docunet_documents";await assert.rejects(publish(),/CHANGED_REFRESH/);
  assert.equal(db.docunet_revisions[0].revision_status,"DRAFT");
  hooks.block="document_definitions";await assert.rejects(publish(),/DEFINITION_CHANGED/);
  assert.equal((await api.getDocuNetViewerBootstrap()).documents.length,0);
});

test("Wix forwards the exact revision and storage stamp and requires the right child source",async()=>{
  for(const [page,id,source,method,type] of [
    ["DocuNet.twh13","#docuNetViewerEmbed","SKANDI_DOCUNET_VIEWER","acknowledgeDocuNetDocument","DOCUNET_ACKNOWLEDGE"],
    ["DocuNet.twh13","#docuNetViewerEmbed","SKANDI_DOCUNET_VIEWER","getDocuNetDocumentAccess","DOCUNET_OPEN_DOCUMENT"],
    ["DocuNet Administration.u5a64","#docuNetAdminEmbed","SKANDI_DOCUNET_ADMIN","getDocuNetRevisionHistory","ADMIN_DOC_HISTORY"],
    ["DocuNet Administration.u5a64","#docuNetAdminEmbed","SKANDI_DOCUNET_ADMIN","registerDocuNetStoredPdf","ADMIN_STORAGE_REGISTER"],
    ["DocuNet Administration.u5a64","#docuNetAdminEmbed","SKANDI_DOCUNET_ADMIN","setDocuNetDocumentStatus","ADMIN_DOC_STATUS"]]){
    let listener;const calls=[],sent=[];
    const $w=key=>{assert.equal(key,id);return {onMessage:fn=>listener=fn,postMessage:m=>sent.push(m)};};
    $w.onReady=fn=>fn();
    load(read("src/pages/"+page+".js"),{$w,[method]:async value=>{calls.push(value);return {ok:true};}},"true");
    const payload={documentId:"id",revisionId:"revision",expectedUpdatedAt:"time",expectedRevisionId:"previous",objectStamp:"etag"};
    await listener({data:{type,source:"wrong",payload}});assert.equal(calls.length,0);
    await listener({data:{type,source,...(source.endsWith("ADMIN")?payload:{payload})}});
    assert.equal(sent[0].source,"SKANDI_WIX_PARENT");assert.equal(calls.length,1);
    if(type==="ADMIN_STORAGE_REGISTER")assert.equal(calls[0].objectStamp,"etag");
    else if(type==="ADMIN_DOC_HISTORY")assert.equal(calls[0].documentId,"id");
    else assert.equal(calls[0].revisionId,"revision");
    if(type==="ADMIN_DOC_STATUS")assert.equal(calls[0].expectedRevisionId,"previous");
    const facade=read("src/backend/SKANDI_CORE/docuNet.web.js").split("\n").find(line=>line.includes(method+"=webMethod("));
    assert.ok(facade.includes("webMethod(Permissions.SiteMember,")&&facade.includes(method+"Core"));
  }
});

test("admin writes return safe codes through Wix without treating a rejected write as a success",async()=>{
  let failure="DOCUNET_PDF_INVALID",listener;
  const sent=[];
  const bindings=Object.fromEntries(functions.map(name=>[name+"Core",async()=>{throw Error(failure);}]));
  const facade=load(read("src/backend/SKANDI_CORE/docuNet.web.js"),{
    ...bindings,Permissions:{SiteMember:"member"},webMethod:(permission,fn)=>{
      assert.equal(permission,"member");
      return fn;
    }
  },"({createDocuNetUpload,finalizeDocuNetUpload,saveDocuNetMetadata,registerDocuNetStoredPdf,setDocuNetDocumentStatus})");
  // An older controller cannot misreport an error object as a successful write.
  await assert.rejects(facade.registerDocuNetStoredPdf({}),/DOCUNET_PDF_INVALID/);
  const $w=()=>({onMessage:fn=>listener=fn,postMessage:m=>sent.push(m)});
  $w.onReady=fn=>fn();
  load(read("src/pages/DocuNet Administration.u5a64.js"),{$w,...facade},"true");
  for(const type of ["ADMIN_STORAGE_REGISTER","ADMIN_DOC_STATUS","ADMIN_DOC_SAVE_WITH_UPLOAD",
    "ADMIN_SUPABASE_UPLOAD_INIT","ADMIN_DOC_SAVE_METADATA"]){
    await listener({data:{source:"SKANDI_DOCUNET_ADMIN",type,requestId:"x"}});
    const message=sent.at(-1);
    assert.equal(message.type,type==="ADMIN_SUPABASE_UPLOAD_INIT"?"ADMIN_SUPABASE_UPLOAD_ERROR":"ADMIN_ERROR");
    assert.equal(message.requestId,"x");
    assert.equal(message.action,type);
    assert.equal(message.message,"DOCUNET_PDF_INVALID");
  }
  failure="private URL and provider details";
  await listener({data:{source:"SKANDI_DOCUNET_ADMIN",type:"ADMIN_DOC_STATUS"}});
  assert.equal(sent.at(-1).message,"DOCUNET_ACTION_UNCONFIRMED");
  assert.doesNotMatch(JSON.stringify(sent),/private URL/);
});

test("admin review separates protected files, registration and revision release",()=>{
  const {JSDOM}=createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
  const base="riaintra-embeds/docunet-admin/skandi-docunet-admin";
  const {window:w}=new JSDOM(read(base+".html"),{url:"https://example.test",runScripts:"outside-only"});
  try{
    const sent=[],d=w.document,find=selector=>d.querySelector(selector);
    w.confirm=()=>true;w.postMessage=m=>sent.push(m);w.eval(read(base+".js"));
    const send=(type,payload)=>w.dispatchEvent(new w.MessageEvent("message",{source:w.parent,
      data:{source:"SKANDI_WIX_PARENT",type,payload}}));
    send("ADMIN_BOOTSTRAP_RESULT",{categories:[{title:"Operations",active:true}],departments:[{id:"DEPT-ABC",name:"Operations"}]});
    send("ADMIN_STORAGE_LIST_RESULT",{files:[{name:"policy.pdf",path:"policy.pdf",linkedElsewhere:true,reference:"Legal policy history"},
      {name:"manual.pdf",path:"manual.pdf",canRegister:true,objectStamp:"stamp"}]});
    assert.equal(d.querySelectorAll("[data-store-register]").length,1);
    assert.equal(find("#storageTable article").querySelectorAll("button").length,1);
    find("[data-store-register]").click();
    assert.ok(find("#publishStatus").disabled);assert.equal(find("#publishStatus").value,"DRAFT");
    assert.ok(find("#saveMetaBtn").hidden);
    find("#category").value="Operations";find("#revision").value="1";find("#documentCode").value="ABC";
    find("#saveDocBtn").click();assert.equal(sent.at(-1).objectStamp,"stamp");
    assert.equal(sent.at(-1).metadata.publishStatus,"DRAFT");
    w.dispatchEvent(new w.MessageEvent("message",{source:w.parent,data:{source:"SKANDI_WIX_PARENT",
      type:"ADMIN_ERROR",message:"DOCUNET_PDF_VALIDATION_FAILED",action:"ADMIN_STORAGE_REGISTER"}}));
    assert.match(find("#status").textContent,/Adobe PDF Services/);
    w.dispatchEvent(new w.MessageEvent("message",{source:w.parent,data:{source:"SKANDI_WIX_PARENT",
      type:"ADMIN_ERROR",message:"DOCUNET_PDF_ACCESS_FAILED",action:"ADMIN_STORAGE_REGISTER"}}));
    assert.match(find("#status").textContent,/could not authenticate/);
    w.dispatchEvent(new w.MessageEvent("message",{source:w.parent,data:{source:"SKANDI_WIX_PARENT",
      type:"ADMIN_ERROR",message:"DOCUNET_PDF_INVALID",action:"ADMIN_STORAGE_REGISTER"}}));
    assert.match(find("#status").textContent,/without a password/);
    assert.match(find("#uploadFileState").textContent,/without a password/);
    assert.equal(find("#saveDocBtn").disabled,false);
    assert.equal(find("#documentCode").value,"ABC");
    send("ADMIN_DOC_SEARCH_RESULT",{documents:[{...meta,id:"doc",_id:"doc",updatedAt:"time",revisionId:"old"}]});
    find("[data-history]").click();assert.equal(sent.at(-1).type,"ADMIN_DOC_HISTORY");
    send("ADMIN_DOC_HISTORY_RESULT",{documentId:"doc",updatedAt:"time",revisions:[
      {revisionId:"new",revision:"2.0",fileName:"next.pdf",status:"DRAFT"}]});
    find("[data-publish-rev]").click();
    assert.equal(sent.at(-1).revisionId,"new");assert.equal(sent.at(-1).expectedRevisionId,"old");
  }finally{w.close();}
});
