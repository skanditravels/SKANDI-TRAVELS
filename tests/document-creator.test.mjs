import { pdfFixture, objectUrl } from "./helpers/docunet-pdf.mjs";
import { parseDocument } from "./helpers/document-rich-parser.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Load the real Wix cores, replacing only platform services and storage.
function core(name, exports, services) {
  const source=readFileSync(new URL("../src/backend/SKANDI_CORE/"+name+".js",import.meta.url),"utf8")
    .replace(/^import\s+[^;]+;\n/gm,"").replace(/^export /gm,"");
  return Function(...Object.keys(services),source+"\nreturn {"+exports+"};")(...Object.values(services));
}
const instant="2026-12-16T00:00:00.000Z";
function fixture(references={}) {
  const session={profile:{skId:"TE1234",station:"ARN"},isSystemAdmin:true,apps:[{id:"docunet-admin"}]};
  const cart={id:randomUUID(),cart_id:"TEST-01",status:"PAID",currency:"SEK",created_at:instant,total:0,member_id:"member"};
  const db={document_versions:[],document_delivery_log:[],document_templates:[],document_instances:[],document_field_mappings:[],booking_carts:[cart],
    document_definitions:["C01","OPS01","PA01","C02"].map(code=>({
      id:randomUUID(),name:code,code,settings:{},field_schema:{},updated_at:instant,active:true,template_version:"1.0",
      customer_instance_access:code==="OPS01"?"NONE":"SECURE_MEMBER_OR_ACCESS_CODE"
    }))};
  const uploads=[],pdfs=[],net={valid:true};
  async function restRequest({table,method="GET",query={},body}) {
    assert.ok(db[table],table);
    let rows=db[table].filter(r=>Object.entries(query).every(([k,v])=>{
      const prop=k.includes("->")?k.split(/->>?/).reduce((obj,name)=>obj?.[name],r):r[k];
      if(v==="is.null")return prop==null;
      if(String(v).startsWith("cs."))return Array.isArray(prop)&&prop.includes(JSON.parse(v.slice(3))[0]);
      if(String(v).startsWith("gt."))return prop>v.slice(3);
      if(String(v).startsWith("lte."))return !!prop&&prop<=v.slice(4);
      if(String(v).startsWith("eq.")) return String(prop)===v.slice(3);
      if(String(v).startsWith("neq.")) return String(prop)!==v.slice(4);
      if(String(v).startsWith("in.("))return v.slice(4,-1).split(",").includes(prop);
      return true;
    }));
    if(table==="booking_carts"&&query.select?.includes("payload->>documentLanguage"))
      rows=rows.map(r=>({...r,documentLanguage:r.payload?.documentLanguage}));
    if(table==="booking_carts"&&/,(r\d+|h)_/.test(query.select)){
      // Exercise PostgREST scalar aliases without giving callers a full payload.
      assert.doesNotMatch(query.select,/email|phone|bornOn|identity|passport|payment|loyalty/);
      const pairs=query.select.split(",").map(v=>v.split(":"));
      rows=rows.map(row=>Object.fromEntries(pairs.map(([key,path])=>[key,
        (path||key).split("->").reduce((p,k)=>p?.[k],row)??null])));
    }
    if(method==="POST"){
      const r={id:randomUUID(),updated_at:instant,...structuredClone(body)};
      db[table].push(r);rows=[r];
    }
    if(method==="PATCH")rows.forEach(r=>Object.assign(r,structuredClone(body)));
    if(method==="GET"&&query.select?.includes("versions:")){
      rows=rows.map(r=>({...r,versions:r.payload?.sharedVersions||r.sections?.[0]?.editions?.sharedVersions,card:r.payload?.card,kind:r.payload?.design?.kind}));
    }else if(table==="document_templates"&&query["payload->>source"]==="eq.SKANDI_CONTENT_V1"){
      if(query.select?.includes("category:")||query.select==="id,revision:payload->revision")rows=rows.map(r=>({...r,...r.payload}));
    }else if(table==="document_templates"&&method==="GET"&&!(query.select==="id"&&query.file_url)){
      assert.equal(query.active,"eq.false");
      assert.equal(query["payload->>source"],"eq.SKANDI_CREATOR_V1");
      assert.ok(query.member_id||query["payload->flow->>reviewer"]&&query["payload->flow->>state"]==="eq.IN_REVIEW"||
        query["payload->flow->>state"]==="eq.SCHEDULED"&&query["payload->flow->>runAt"]);
    }
    if(table==="document_definitions"&&query.select?.includes("settings->>source"))
      rows=rows.map(({settings,...r})=>({...r,source:settings?.source}));
    if(table==="document_definitions"&&query.select?.includes("creator_kind:"))
      rows=rows.map(r=>({...r,creator_kind:r.field_schema.layout.kind,field_schema:undefined}));
    return structuredClone(rows);
  }
  const peers=new Map();
  const services={restRequest,createHash,randomUUID,SkandiError:Error,peers,
    EMAIL_PLATFORM:{siteUrl:"https://example.test"},APP_ROUTES:{myTrips:"/profile?tab=trips"},
    SITE_MAP:{documentControl:"/staff/definitions",docunet:"/staff/reader",policies:"/policies",internalPolicies:"/staff/policy",
      opsControl:"/staff/ops",alteaLaunchpad:"/staff/launchpad",successFactors:"/staff/hr",
      alteaReservations:"/staff/reservations",financeControl:"/staff/finance"},...references,
    documentStaffProfileCore:async key=>peers.get(key),
    getCurrentCustomerMemberCore:async()=>({_id:"member"}),requireStaffPortalSessionCore:async()=>session,
    renderDocumentPdf:async args=>{
      pdfs.push(args);
      return {size:4,fileName:"example.pdf",base64:"JVBERg==",...(args.editions?.length?{editionPages:{en:1,sv:3}}:{})};
    },
    getDocuNetAdminBootstrapCore:async()=>({categories:[{title:"Operations",active:true},{title:"Old",active:false}]}),
    createDocuNetUploadCore:async data=>{
      uploads.push(data);
      return {requestId:data.requestId,bucket:"docunet-controlled",path:"test.pdf"};
    },
    storageUploadBase64Object:async args=>{
      assert.equal(args.upsert,false);
      return {ok:true,sizeBytes:net.valid?4:3,path:args.path};
    },
    finalizeDocuNetUploadCore:async({requestId})=>{
      assert.equal(requestId,uploads.at(-1).requestId);
      net.revision={revisionId:randomUUID(),current:true,revision:"1.0",status:"DRAFT"};
      return {ok:true,status:"DRAFT",documentId:"doc",revisionId:net.revision.revisionId};
    },
    resumeCreatorUploadCore:async()=>null,
    getDocuNetRevisionHistoryCore:async()=>({available:net.revision?.status==="PUBLISHED",updatedAt:instant,revisions:[net.revision]}),
    publishScheduledDocuNetCore:async (input,author)=>{
      assert.equal(author.profile.skId,"TE1234");
      assert.equal(input.revisionId,net.revision.revisionId);
      net.revision.status="PUBLISHED";
      return {ok:true,document:{id:"doc",publishStatus:"PUBLISHED",revisionId:net.revision.revisionId,updatedAt:instant}};
    },
    setDocuNetDocumentStatusCore:async input=>{
      assert.equal(input.expectedRevisionId,net.revision.revisionId);
      assert.equal(input.expectedUpdatedAt,instant);
      assert.equal(input.publishStatus,"PUBLISHED");
      net.revision.status="PUBLISHED";
      return {ok:true,document:{id:"doc",publishStatus:"PUBLISHED",revisionId:net.revision.revisionId}};
    }
  };
  Object.assign(services,core("documentRich","checkSectionReferences,normalizeRichHtml,richPlainText",{parseDocument,Buffer}));
  for(const [name,exports] of [
    ["documentBookingTables","bookingTables,tableConfig,testTableRows,loadBookingRows,expandBookingTables"],
    ["documentTranslations","reviewEditions,requireReviewedEditions,missingTerms"],
    ["documentContent","sharedContent,contentIndex,retainContentLinks,policyContentLinks,verifyContentLinks"],
    ["documentWorkflow","releaseFingerprint,releaseDate,reviewNote,recordEvent,publicFlow,assignedTo,checkDecision,checkedProfile,reviewTransition,requireRelease,scheduleRelease"],
    ["policyControl","policyCreatorSessionCore,policyCreatorAccessCore"],
    ["documentEditions","templateAvailable,letterhead,translateDesign,localizedSchema,bookingLanguage,chooseEdition,bookingEdition,editionHtml,documentLanguage,bookingSources,documentFacts,resolveBookingSections,validateCondition,bookingProjection"],
    ["documentForms","activeMappings,buildForm,editableDefinition,formFields,managedForm,pinDefinition,staffAnswers,validateValue"],
    ["documentExecution","executionSettings,signatureOffer,mayDecide,executionSummary,prepareDelivery"],
    ["documentDistribution","distributionReport"],
    ["documentControl","getDocumentControlBootstrapCore,getDocumentControlRecordCore,publishCreatorDefinitionCore,createControlledDocumentCore,saveDocumentDefinitionCore,ownedCustomerDocument,customerDocumentSummary,canAcknowledgeDocument,listMyBookingDocumentsCore"],
    ["documentFiller","getDocumentFillerPayloadCore,downloadDocumentFillerCore"],
    ["documentCreator","documentCreatorCore,runDocumentReleaseSchedule"]
  ])Object.assign(services,core(name,exports,services));
  const run=async(action,row={},extra={})=>services.documentCreatorCore({action,input:{
    id:row.id,updatedAt:row.updatedAt,confirmed:true,...extra}});
  const save=async(design,row)=> (await run("SAVE",row,{design})).row;
  const approve=async (design,row,language="sv")=>
    (await run("SAVE",row,{design,approveLanguages:[language]})).row;
  return {session,db,net,uploads,pdfs,cart,run,save,approve,...services};
}
const field=(name,options={})=>({label:name,key:"form_"+name,type:"string",width:6,group:"Details",audience:"staff",...options});
const design=(code,kind,fields)=>({code,kind,title:"Sample",category:"Operations",owner:"Staff",fields,
  sections:[{title:"Purpose",body:"Read before completing."}]});

test("a private author draft checks identity, destination permissions and concurrent revisions before activation",async()=>{
  const f=fixture(), d=design("OPS01","REPORT",[field("action")]);
  const first=await f.save(d);
  assert.equal(f.db.document_templates[0].active,false);
  assert.deepEqual(f.db.document_definitions[1].field_schema,{});
  f.session.profile.skId="TE4321";
  assert.equal((await f.run("LIST")).rows.length,0);
  await assert.rejects(f.run("OPEN",first),/CREATOR_ACCESS/);
  f.session.profile.skId="TE1234";
  f.session.permissionPreset="read-only";
  await assert.rejects(f.run("PUBLISH",first),/POLICY_CONTROL_ACCESS_REQUIRED/);
  f.session.permissionPreset="";
  f.session.isSystemAdmin=false;f.session.permissionKeys=["policy.manage"];
  await assert.rejects(f.run("PUBLISH",first),/CREATOR_ACCESS/);
  f.session.permissionKeys.push("documents.manage");
  const latest=await f.save(d,first);
  await assert.rejects(f.run("PUBLISH",first),/DOCUMENT_CHANGED_RELOAD/);
  await assert.rejects(f.run("PUBLISH",latest,{confirmed:false}),/DOCUMENT_CHANGED_RELOAD/);
  const published=(await f.run("PUBLISH",latest)).row;
  assert.equal(published.receipt.version,"1.1");
  await assert.rejects(f.save(d),/CREATOR_EXISTS/);
  await assert.rejects(f.saveDocumentDefinitionCore({code:d.code}),/DOCUMENT_FORM_LOCKED/);
  assert.equal((await f.run("LIST")).rows.length,1);
  assert.equal(f.db.document_instances.length,0);
});

test("read-only booking facts are manager controlled, held until issue and pinned across later revisions",async()=>{
  const f=fixture(),d={...design("C01","CONFIRMATION",[
    field("reference",{source:"reference",required:true}),field("amount",{source:"total"}),field("internal")
  ]),booking:true};
  const live=(await f.run("PUBLISH",await f.save(d))).row;
  const input={code:"C01",bookingId:f.cart.cart_id};
  f.session.isSystemAdmin=false;f.session.permissionKeys=["document-control"];
  await assert.rejects(f.createControlledDocumentCore(input),/DOCUMENT_CONTROL_ACCESS_REQUIRED/);
  f.session.isSystemAdmin=true;
  await assert.rejects(f.createControlledDocumentCore({code:"C01"}),/DOCUMENT_BOOKING_REQUIRED/);
  await f.createControlledDocumentCore(input);
  const doc=f.db.document_instances[0], args={documentId:doc.id,bookingId:f.cart.cart_id};
  const payload=doc.live_payload;
  assert.deepEqual(payload.fields,{form_reference:"TEST-01",form_amount:"0"});
  assert.throws(()=>f.staffAnswers(payload.form.schema,payload.fields,{form_amount:"200"},[],false),/NOT_EDITABLE/);
  assert.deepEqual((await f.listMyBookingDocumentsCore(args)).documents,[]);
  await assert.rejects(f.getDocumentFillerPayloadCore(args),/NOT_ACCESSIBLE/);
  payload.fields.form_internal="staff only";
  doc.status="ISSUED";doc.issued_payload=structuredClone(payload);doc.issued_at=instant;
  const revision=(await f.run("REVISE",live)).row;
  d.sections[0].body="Replacement text";
  const next=(await f.run("PUBLISH",await f.save(d,revision))).row;
  assert.equal(next.receipt.version,"1.2");
  const copy=await f.getDocumentFillerPayloadCore(args);
  assert.equal(copy.definition.template_version,"1.1");
  assert.equal(copy.definition.instructions[0].body,"Read before completing.");
  assert.equal(copy.editable,false);
  assert.ok(copy.definition.field_schema.properties.form_amount.readOnly);
  assert.doesNotMatch(JSON.stringify(copy),/staff only|form_internal/);
  assert.equal((await f.listMyBookingDocumentsCore(args)).documents.length,1);
  f.cart.member_id="another";
  await assert.rejects(f.getDocumentFillerPayloadCore(args),/BOOKING_ACCESS_DENIED/);
});

test("member forms show the assigned fields and sign the reviewed terms, with staff notes kept private",async()=>{
  const f=fixture(),d={...design("PA01","FORM",[field("guardian",{audience:"customer"}),field("handover")]),
    booking:true,signature:true,approval:true};
  await f.run("PUBLISH",await f.save(d));
  await f.createControlledDocumentCore({code:d.code,bookingId:"TEST-01"});
  const doc=f.db.document_instances[0],args={bookingId:"TEST-01",documentId:doc.id};
  const form=await f.getDocumentFillerPayloadCore(args);
  assert.ok(form.editable);
  assert.deepEqual(Object.keys(form.definition.field_schema.properties),["form_guardian"]);
  assert.ok(doc.requires_approval && doc.requires_signature);
  doc.status="WAITING_FOR_SIGNATURE";
  doc.live_payload.execution={signature:true,revision:doc.version};
  const before=await f.getDocumentFillerPayloadCore(args);
  doc.live_payload.form.schema.layout.sections[0].body="Different terms";
  const after=await f.getDocumentFillerPayloadCore(args);
  assert.notEqual(before.signature.digest,after.signature.digest);
});
test("custom templates start staff-only, reject protected codes, invalid fields and required provider mappings",async()=>{
  const f=fixture(),d=design("AG-101","AGREEMENT",[field("parties")]);
  await assert.rejects(f.save({...d,code:"PA01"}),/CREATOR_CODE/);
  await assert.rejects(f.save({...d,fields:[field("name",{audience:"customer"})]}),/FIELD_CONFIGURATION/);
  const draft=await f.save(d);
  f.db.document_field_mappings.push({document_code:d.code,active:true,field_name:"code",required:true});
  await assert.rejects(f.run("PUBLISH",draft),/CREATOR_MAPPING_REQUIRED/);
  const reopened=(await f.run("OPEN",draft)).row;
  assert.equal(reopened.status,"DRAFT");
  f.db.document_field_mappings=[];
  await f.run("PUBLISH",reopened);
  const def=f.db.document_definitions.at(-1);
  assert.equal(def.code,d.code);
  assert.equal(def.public_template_access,"HIDDEN");
  assert.equal(def.customer_instance_access,"NONE");
  assert.equal(def.allow_self_start,false);
  assert.equal(def.template_version,"1.0");
});
async function connectedCreator(){
  const f=fixture(),{db,session}=f;
  const failures={uploads:0};
  Object.assign(db,{docunet_categories:[{id:"ops",title:"Operations",active:true}],docunet_documents:[],
    docunet_revisions:[],docunet_receipts:[],docunet_audit_events:[],docunet_upload_sessions:[],
    legal_policies:[],legal_policy_revisions:[],document_attachments:[]});
  const pdf=await pdfFixture(7), original=pdf.bytes;
  let info;
  const docunet=core("docuNet",[
    "createDocuNetUploadCore","finalizeDocuNetUploadCore","getDocuNetRevisionHistoryCore","resumeCreatorUploadCore","checkCreatorDocuNetCore",
    "setDocuNetDocumentStatusCore","getDocuNetViewerBootstrapCore","getDocuNetDocumentAccessCore"
  ],{...f,storageCreateSignedUploadUrl:async()=>({signedUrl:"https://example.test/upload"}),
    storageGetObjectInfo:async({bucket,path})=>{
      assert.equal(bucket,info.bucket_id);
      assert.equal(path,info.name);
      return structuredClone(info);
    },
    storageCreateSignedReadUrl:async({path})=>({signedUrl:objectUrl(path)}),
    inspectDocuNetPdf:pdf.verify
  });
  const {documentCreatorCore}=core("documentCreator","documentCreatorCore",{...f,...docunet,
    EMAIL_PLATFORM:{siteUrl:"https://example.test"},SITE_MAP:{docunet:"/staff/reader"},
    getDocuNetRevisionHistoryCore:async input=>{
      if(failures.history)throw Error("history interrupted");
      return docunet.getDocuNetRevisionHistoryCore(input);
    },
    setDocuNetDocumentStatusCore:async input=>{
      const response=await docunet.setDocuNetDocumentStatusCore(input);
      if(failures.status)throw Error("lost release confirmation");
      return response;
    },
    restRequest:async input=>{
      if(failures.receipt&&input.table==="document_templates"&&input.body?.status===failures.receipt)
        throw Error("cannot save receipt");
      return f.restRequest(input);
    },
    renderDocumentPdf:async()=>({fileName:"test.pdf",size:original.length,base64:original.toString("base64")}),
    storageUploadBase64Object:async args=>{
      failures.uploads++;
      assert.equal(args.upsert,false);
      pdf.bytes=Buffer.from(args.dataBase64,"base64");
      const result={ok:true,path:args.path,sizeBytes:pdf.bytes.length};
      info={id:randomUUID(),bucket_id:args.bucket,name:args.path,size:result.sizeBytes,
        content_type:failures.missingType?null:args.mimeType,etag:"file-version",metadata:null};
      return result;
    }
  });
  const send=async(action,row,extra={})=>(await documentCreatorCore({action,input:{
    id:row.id,updatedAt:row.updatedAt,confirmed:true,...extra}})).row;
  const check=async row=>(await documentCreatorCore({action:"CHECK_RELEASE",input:{
    id:row.id,updatedAt:row.updatedAt}})).report;
  const create=()=>f.save({...design("OPS-202","MANUAL",[]),revision:"1.0",requiresAcknowledgement:true,
    services:["ALL"],markets:["ALL"],audiences:["OPS"]});
  const inspect=async row=>(await documentCreatorCore({action:"DISTRIBUTION",input:{id:row.id,updatedAt:row.updatedAt}})).report;
  return {f,session,pdf,original,docunet,send,check,inspect,create,db,failures,getFile:()=>info};
}

test("Creator stages a private storage object, publishes its exact revision and admits only assigned staff",async()=>{
  const {f,session,pdf,original,docunet,send,db,failures,getFile}=await connectedCreator();
  failures.missingType=true;
  const draft=await f.save({...design("OPS-202","MANUAL",[]),revision:"1.0",requiresAcknowledgement:true,
    services:["ALL"],markets:["ALL"],audiences:["OPS"]});
  await assert.rejects(send("STAGE",draft),/STORAGE_EXPECTED_PDF/);
  const restored=(await f.run("OPEN",draft)).row;
  assert.equal(restored.status,"DRAFT");
  assert.equal(restored.releaseFailed,true);
  assert.equal(db.docunet_revisions.length,0);
  assert.equal(pdf.reads.length,0);
  const info=getFile();info.content_type="application/pdf";
  const staged=await send("STAGE",restored);
  assert.equal(staged.status,"STAGED");
  assert.equal(db.docunet_upload_sessions.length,1);
  assert.ok(db.docunet_upload_sessions[0].completed_at);
  assert.equal(db.docunet_revisions.length,1);
  assert.equal(db.docunet_revisions[0].storage_path,info.name);
  session.profile.departmentId="OPS";
  const library=async()=>(await docunet.getDocuNetViewerBootstrapCore()).documents;
  assert.deepEqual(await library(),[]);
  const live=await send("PUBLISH",staged);
  assert.equal(live.status,"PUBLISHED");
  assert.equal(live.receipt.revisionId,staged.receipt.revisionId);
  assert.deepEqual(pdf.reads,[objectUrl(info.name),objectUrl(info.name)]);
  assert.equal(db.docunet_revisions[0].checksum_sha256,createHash("sha256").update(original).digest("hex"));
  assert.equal(db.docunet_documents[0].page_count,7);
  assert.equal(db.docunet_audit_events.find(e=>e.event_type==="DOCUNET_REVISION_CREATED").payload.provider,"PDF_LIB");
  session.apps=[{id:"docunet-viewer"}];
  assert.equal((await library())[0].revisionId,live.receipt.revisionId);
  assert.equal((await docunet.getDocuNetDocumentAccessCore(live.receipt)).pages,7);
  session.profile.departmentId="OTHER";
  assert.deepEqual(await library(),[]);
  await assert.rejects(docunet.getDocuNetDocumentAccessCore(live.receipt),/UNAVAILABLE/);
});

test("release checks read the saved manual, verify the live revision and respect the current audience",async()=>{
  const {create,check,send,db,session,failures}=await connectedCreator();
  const draft=await create();
  assert.equal((await check(draft)).state,"READY");
  assert.equal(failures.uploads,0);
  assert.equal(db.docunet_revisions.length,0);
  const staged=await send("STAGE",draft);
  const before=structuredClone(db);
  const report=await check(staged);
  assert.equal(report.state,"STAGED");assert.equal(report.pages,7);
  assert.equal(report.href,undefined);assert.deepEqual(report.audiences,["OPS"]);
  assert.deepEqual(db,before);
  await assert.rejects(check(draft),/DOCUMENT_CHANGED_RELOAD/);
  const live=await send("PUBLISH",staged);
  const unavailable=await check(live);
  assert.equal(unavailable.state,"PUBLISHED");
  assert.equal(unavailable.audienceMatch,false);assert.equal(unavailable.href,undefined);
  session.profile.departmentId="OPS";
  const verified=await check(live);
  assert.equal(verified.href,"https://example.test/staff/reader?documentId="+live.receipt.documentId);
  assert.doesNotMatch(JSON.stringify(verified),/requestId|storage_path|checksum|signedUrl/);
  assert.equal(db.docunet_receipts.length,0);
  db.document_definitions.at(-1).active=false;
  await assert.rejects(check(live),/DOCUNET_DOCUMENT_CHANGED_REFRESH|CREATOR_NOT_AVAILABLE/);
  session.apps=[];
  await assert.rejects(check(live),/CREATOR_ACCESS/);
});

test("lost DocuNet confirmations resume the original revision without reuploading or republishing",async()=>{
  const {create,check,send,db,session,failures}=await connectedCreator();
  const draft=await create();
  failures.history=true;
  await assert.rejects(send("STAGE",draft),/history interrupted/);
  const restored=await send("OPEN",draft);
  assert.equal(restored.releaseFailed,true);
  assert.doesNotMatch(JSON.stringify(restored),/requestId|checksum|creator-[0-9a-f]{8}-/);
  await assert.rejects(check(restored),/CREATOR_RETRY_PENDING/);
  failures.history=false;
  session.apps=[];await assert.rejects(send("STAGE",restored),/CREATOR_ACCESS/);
  session.apps=[{id:"docunet-admin"}];
  const staged=await send("STAGE",restored,{requestId:"foreign",checksum:"a".repeat(64)});
  assert.equal(failures.uploads,1);
  assert.equal(staged.receipt.revisionId,db.docunet_revisions[0].id);
  assert.equal(db.docunet_revisions.length,1);
  assert.equal(db.docunet_upload_sessions.length,1);
  assert.equal(db.docunet_documents[0].publish_status,"DRAFT");
  failures.status=true;
  await assert.rejects(send("PUBLISH",staged),/lost release confirmation/);
  const pending=await send("OPEN",staged);
  assert.equal((await check(pending)).state,"PUBLISHED");
  const published=await send("PUBLISH",pending);
  assert.equal(published.status,"PUBLISHED");
  assert.equal(db.docunet_audit_events.filter(e=>e.event_type==="DOCUNET_STATUS_CHANGED").length,1);
  assert.equal(failures.uploads,1);
});

test("recovery requires a stale lock, a matching owner and the exact reviewed file",async()=>{
  const {create,send,db,pdf,failures,session}=await connectedCreator();
  const draft=await create();
  failures.receipt="STAGED";
  await assert.rejects(send("STAGE",draft),/cannot save receipt/);
  const fresh=await send("OPEN",draft);
  assert.equal(fresh.status,"PROCESSING");assert.equal(fresh.recovery,"STAGE");
  await assert.rejects(send("RECOVER",fresh),/CREATOR_STILL_PROCESSING/);
  db.document_templates[0].updated_at=new Date(Date.now()-180000).toISOString();
  const expired=await send("OPEN",draft);
  await assert.rejects(send("RECOVER",expired,{confirmed:false}),/CREATOR_REVIEW_STATE/);
  failures.receipt=null;
  session.agentId="different-actor";
  await assert.rejects(send("RECOVER",expired),/OWNER_MISMATCH/);
  delete session.agentId;
  const restored=await send("OPEN",draft);
  pdf.bytes=Buffer.from(pdf.bytes);pdf.bytes[12]^=1;
  await assert.rejects(send("STAGE",restored),/DOCUNET_STORAGE_CHANGED_REFRESH/);
  assert.equal(failures.uploads,1);assert.equal(db.docunet_revisions.length,1);
});

test("a lost final write is recoverable without repeating approval, publication or upload",async()=>{
  const {create,send,db,failures}=await connectedCreator();
  const staged=await send("STAGE",await create());
  failures.receipt="PUBLISHED";
  await assert.rejects(send("PUBLISH",staged),/cannot save receipt/);
  failures.receipt=null;
  db.document_templates[0].updated_at=new Date(Date.now()-180000).toISOString();
  const stale=await send("OPEN",staged);
  const live=await send("RECOVER",stale);
  assert.equal(live.status,"PUBLISHED");
  assert.equal(live.receipt.revisionId,staged.receipt.revisionId);
  assert.equal(db.docunet_audit_events.filter(e=>e.event_type==="DOCUNET_STATUS_CHANGED").length,1);
  await assert.rejects(send("RECOVER",stale),/DOCUMENT_CHANGED_RELOAD/);
});

test("template checks create no copy, and a lost Document Control receipt reuses the active version",async()=>{
  const f=fixture();
  const draft=await f.save(design("OPS01","REPORT",[field("note")]));
  const before=structuredClone(f.db);
  assert.equal((await f.run("CHECK_RELEASE",draft)).report.state,"READY");
  assert.deepEqual(f.db,before);
  const {documentCreatorCore}=core("documentCreator","documentCreatorCore",{...f,
    publishCreatorDefinitionCore:async(...args)=>{await f.publishCreatorDefinitionCore(...args);throw Error("lost response");}});
  await assert.rejects(documentCreatorCore({action:"PUBLISH",input:{id:draft.id,updatedAt:draft.updatedAt,confirmed:true}}),/lost response/);
  const retry=(await f.run("OPEN",draft)).row;
  const version=f.db.document_definitions[1].template_version;
  const published=(await f.run("PUBLISH",retry)).row;
  assert.equal(published.receipt.version,version);
  assert.equal((await f.run("CHECK_RELEASE",published)).report.state,"PUBLISHED");
  assert.equal(f.db.document_instances.length,0);
  assert.equal(f.db.document_definitions[1].settings.formRevisions.length,1);
});

test("a retry cannot claim a previous template when the author edited the draft after a lost reply",async()=>{
  const f=fixture();
  const draft=await f.save(design("OPS01","REPORT",[field("note")]));
  const {documentCreatorCore}=core("documentCreator","documentCreatorCore",{...f,
    publishCreatorDefinitionCore:async(...args)=>{await f.publishCreatorDefinitionCore(...args);throw Error("lost response");}});
  await assert.rejects(documentCreatorCore({action:"PUBLISH",input:{id:draft.id,updatedAt:draft.updatedAt,confirmed:true}}),/lost response/);
  const retry=(await f.run("OPEN",draft)).row;
  const changed=await f.save({...retry.design,title:"Revised wording"},retry);
  await assert.rejects(f.run("PUBLISH",changed),/DOCUMENT_CHANGED_RELOAD/);
  const latest=(await f.run("OPEN",changed)).row;
  await assert.rejects(f.run("PUBLISH",latest),/DOCUMENT_CHANGED_RELOAD/);
  assert.equal((await f.run("OPEN",latest)).row.status,"DRAFT");
  assert.equal(f.db.document_definitions[1].settings.formRevisions.length,1);
});

test("changing the staged distribution prevents publication recovery even if the bytes have not changed",async()=>{
  const {create,send,db,failures}=await connectedCreator();
  const draft=await create();
  failures.history=true;
  await assert.rejects(send("STAGE",draft),/history interrupted/);
  failures.history=false;
  db.docunet_documents[0].audiences=["ALL"];
  await assert.rejects(send("STAGE",await send("OPEN",draft)),/DOCUNET_DOCUMENT_CHANGED_REFRESH/);
  assert.equal(failures.uploads,1);
  assert.equal(db.docunet_documents[0].publish_status,"DRAFT");
});

test("DocuNet requires valid scope, a verified upload and a separate explicit publish of that revision",async()=>{
  const f=fixture(),d={...design("OPS-101","MANUAL",[]),services:["ALL"],markets:["SE"],audiences:["OPS"],
    requiresAcknowledgement:true,revision:"1.0"};
  assert.deepEqual((await f.run("LIST")).categories,["Operations"]);
  await assert.rejects(f.save({...d,audiences:["ALL","OPS"]}),/DOCUNET_SCOPE_REQUIRED/);
  const draft=await f.save(d);
  await assert.rejects(f.run("PUBLISH",draft),/DOCUMENT_CHANGED_RELOAD/);
  f.net.valid=false;
  await assert.rejects(f.run("STAGE",draft),/CREATOR_UNCONFIRMED/);
  assert.equal(f.net.revision,undefined);
  f.net.valid=true;
  const staged=(await f.run("STAGE",(await f.run("OPEN",draft)).row)).row;
  assert.equal(staged.status,"STAGED");
  assert.equal(f.net.revision.status,"DRAFT");
  assert.equal(f.uploads.at(-1).metadata.requiresAcknowledgement,true);
  assert.deepEqual(f.uploads.at(-1).metadata.audiences,["OPS"]);
  assert.deepEqual(f.pdfs.at(-1).layout.sections,d.sections);
  f.session.apps=[];
  await assert.rejects(f.run("PUBLISH",staged),/CREATOR_ACCESS/);
  f.session.apps=[{id:"docunet-admin"}];
  const live=(await f.run("PUBLISH",staged)).row;
  assert.equal(live.receipt.destination,"DocuNet");
  assert.equal(live.receipt.revisionId,f.net.revision.revisionId);
  const revision=(await f.run("REVISE",live)).row;
  assert.equal(revision.design.revision,"1.1");
  await assert.rejects(f.save({...revision.design,audiences:["ALL"]},revision),/CREATOR_METADATA/);
});

test("a failed draft query or category read does not remove authorized tools or imply an empty register",async()=>{
  const creator=core("documentCreator","documentCreatorCore",{
    ...core("documentEditions","bookingSources",{}),
    ...core("documentBookingTables","bookingTables",{}),
    policyCreatorSessionCore:async()=>({skId:"TE1234",session:{isSystemAdmin:true,apps:[{id:"docunet-admin"}]}}),
    restRequest:async()=>{throw Error("storage unavailable");},
    getDocuNetAdminBootstrapCore:async()=>{throw Error("category service unavailable");}
  });
  const result=await creator.documentCreatorCore({action:"LIST"});
  assert.deepEqual(result.caps,{manual:true,template:true});
  assert.equal(result.draftsUnavailable,true);
  assert.equal(result.categoriesUnavailable,true);
  assert.doesNotMatch(JSON.stringify(result),/service unavailable|storage unavailable/);
});

test("the pinned heading, signature digest, preview and member layout use only permitted content",async()=>{
  const f=fixture();
  const d={...design("PA01","FORM",[field("guardian",{audience:"customer",group:"Contact",width:8}),
    field("review",{group:"Restricted staff review",box:"long"})]),
    booking:true,signature:true,confidential:true,completedBy:"Booking member",returnTo:"Travel documents",
    instructions:"Review each contact before signing."};
  const draft=await f.save(d);
  await f.run("PDF",draft,{customerCopy:true});
  assert.deepEqual(f.pdfs.at(-1).sections.map(x=>x.key),["form_guardian"]);
  await f.run("PUBLISH",draft);
  await f.createControlledDocumentCore({code:"PA01",bookingId:"TEST-01"});
  const doc=f.db.document_instances[0],args={documentId:doc.id,bookingId:"TEST-01"};
  doc.live_payload.fields.form_review="Internal only";
  const staff=await f.getDocumentControlRecordCore(args);
  assert.equal(staff.layout.grid.form_review.box,"long");
  assert.equal(staff.layout.header.completedBy,d.completedBy);
  const view=await f.getDocumentFillerPayloadCore(args);
  assert.deepEqual(Object.keys(view.definition.layout.grid),["form_guardian"]);
  assert.equal(view.definition.layout.grid.form_guardian.width,8);
  assert.equal(view.definition.layout.header.instructions,d.instructions);
  assert.doesNotMatch(JSON.stringify(view),/Restricted staff|form_review|Internal only|creator|TE1234/);
  doc.status="WAITING_FOR_SIGNATURE";
  doc.live_payload.execution={signature:true,revision:doc.version};
  const first=(await f.getDocumentFillerPayloadCore(args)).signature;
  doc.live_payload.form.schema.layout.header.instructions="Updated instructions";
  const second=(await f.getDocumentFillerPayloadCore(args)).signature;
  assert.notEqual(first.digest,second.digest);
});

test("manual section hierarchy and letterhead survive drafts, preview, DocuNet staging and a new revision",async()=>{
  const f=fixture(),d={...design("MAN-TEST","MANUAL",[]),services:["ALL"],markets:["ALL"],audiences:["ALL"],
    revision:"1.0",toc:true,brand:"altea",footerStyle:"group",contact:"Operations desk",
    footerText:"Approved company details",recipient:"Operations staff",reference:"OPS-01",classification:"Internal",
    confidential:true,sections:[
      {title:"First",body:"Start",depth:0},{title:"First detail",body:"Detail",depth:1},
      {title:"Third level",body:"More",depth:2},{title:"Next chapter",body:"End",depth:0}
    ]};
  const list=await f.run("LIST");
  assert.equal(list.manualLetterhead,true);
  await assert.rejects(f.save({...d,sections:[{title:"Invalid",body:"",depth:1}]}),/CREATOR_SECTION_DEPTH/);
  await assert.rejects(f.save({...d,sections:[d.sections[0],{title:"Skipped",body:"",depth:2}]}),/CREATOR_SECTION_DEPTH/);
  await assert.rejects(f.save({...d,brand:"https://example.com/logo.svg"}),/CREATOR_LETTERHEAD/);
  await assert.rejects(f.save({...d,footerStyle:"unapproved"}),/CREATOR_LETTERHEAD/);
  const draft=await f.save(d);
  assert.deepEqual(draft.design.sections.map(({reviewId,...s})=>s),d.sections);
  assert.equal(new Set(draft.design.sections.map(s=>s.reviewId)).size,d.sections.length);
  assert.equal(draft.design.toc,true);
  await f.run("PDF",draft);
  const layout=f.pdfs.at(-1).layout;
  assert.deepEqual(layout.sections,d.sections);
  assert.equal(layout.toc,true);
  assert.equal(layout.letterhead.brand,"altea");
  assert.equal(layout.letterhead.footerStyle,"group");
  assert.equal(layout.letterhead.footerText,d.footerText);
  assert.equal(layout.letterhead.owner,d.owner);
  const staged=(await f.run("STAGE",draft)).row;
  const published=(await f.run("PUBLISH",staged)).row;
  const revised=(await f.run("REVISE",published)).row;
  assert.equal(revised.design.brand,"altea");
  assert.equal(revised.design.toc,true);
  assert.deepEqual(revised.design.sections,draft.design.sections);
});
test("agreement letterhead is pinned with the template and survives its issuance",async()=>{
  const f=fixture(),d={...design("AG-TEST","AGREEMENT",[field("parties")]),brand:"group",
    footerStyle:"minimal",classification:"Confidential",footerText:"Approved footer",confidential:true};
  const draft=await f.save(d);
  await f.run("PUBLISH",draft);
  const def=f.db.document_definitions.at(-1);
  assert.equal(def.field_schema.layout.letterhead.brand,"group");
  assert.equal(def.field_schema.layout.letterhead.footerText,"Approved footer");
  assert.equal(def.field_schema.layout.letterhead.confidential,true);
  assert.equal(def.customer_instance_access,"NONE");
  await f.createControlledDocumentCore({code:d.code});
  const doc=f.db.document_instances.at(-1);
  assert.equal(doc.live_payload.form.schema.layout.letterhead.brand,"group");
});

test("rich sections remain pinned and unsaved draft preview has no storage side effects",async()=>{
  const f=fixture(),d=design("RICH-AG","AGREEMENT",[field("party")]);
  d.sections=[{title:"Terms",body:"",bodyHtml:'<p><strong>Important</strong> <em>terms</em></p><script>bad()</script><table><tr><th>Item</th><th>Value</th></tr><tr><td>A</td><td>B</td></tr></table>'}];
  const preview=await f.run("DRAFT_PDF",{}, {design:d});
  assert.match(preview.file.base64,/^JVBER/);
  assert.equal(f.db.document_templates.length,0);
  assert.equal(f.db.document_instances.length,0);
  const draft=await f.save(d);
  assert.match(draft.design.sections[0].bodyHtml,/<strong>Important<\/strong>/);
  assert.doesNotMatch(draft.design.sections[0].bodyHtml,/script|bad\(\)/);
  assert.match(draft.design.sections[0].body,/Important terms/);
  await f.run("PUBLISH",draft);
  assert.match(f.db.document_definitions.at(-1).field_schema.layout.sections[0].bodyHtml,/<table>/);
});

function multilingual(code="C01"){
  return {...design(code,code==="C02"?"INVOICE":"CONFIRMATION",[
    field("reference",{source:"reference",required:true}),field("total",{source:"total"}),field("private")]),
    language:"en",style:"sections",booking:true,translations:{sv:{
      title:"Bokningsbekräftelse",sections:[{title:"Resa",body:"Kontrollera din bokning."}],
      fields:{form_reference:{group:"Resa",label:"Bokningsnummer"},form_total:{group:"Pris",label:"Totalt"},
        form_private:{group:"Internt",label:"Intern anteckning"}}}}};
}
test("one published definition selects the saved booking language, pins the selected strings and keeps field grants",async()=>{
  const f=fixture(),d=multilingual();
  d.translations.sv.fields.form_private.audience="customer";
  const draft=await f.approve(d);
  await f.run("PDF",draft,{language:"sv-SE",customerCopy:true});
  assert.equal(f.pdfs.at(-1).title,"Bokningsbekräftelse");
  assert.ok(!f.pdfs.at(-1).sections.some(s=>s.label.includes("Intern")));
  await f.run("PUBLISH",draft);
  const def=f.db.document_definitions[0];
  assert.equal(f.db.document_templates.length,1);
  assert.equal(def.field_schema.layout.language,"en");
  f.cart.payload={documentLanguage:"sv-SE"};
  await f.createControlledDocumentCore({code:"C01",bookingId:"TEST-01",language:"en"});
  const copy=f.db.document_instances[0].live_payload;
  assert.equal(copy.definitionName,"Bokningsbekräftelse");
  assert.equal(copy.form.schema.properties.form_reference.label,"Bokningsnummer");
  assert.equal(copy.form.schema.properties.form_private.customerVisible,false);
  assert.equal(copy.form.schema.layout.translations,undefined);
  assert.equal(copy.documentLanguage,"sv");
  const delivery=f.bookingEdition(def,f.cart);
  assert.equal(delivery.fields.length,2);
  assert.equal(delivery.fields[1].text,"0");
  assert.equal(f.editionHtml(delivery).includes("Intern anteckning"),false);
  def.field_schema.layout.translations.sv.title="Revision";
  assert.equal(copy.definitionName,"Bokningsbekräftelse");
  f.cart.payload.documentLanguage="FI";
  await assert.rejects(f.createControlledDocumentCore({code:"C01",bookingId:"TEST-01"}),/LANGUAGE_UNAVAILABLE/);
  assert.throws(()=>f.bookingEdition(def,f.cart),/LANGUAGE_UNAVAILABLE/);
  assert.equal(f.db.document_instances.length,1);
  assert.deepEqual(["nb-NO","nn","dk","da-DK","fi_FI","sv-SE","en-US"].map(f.documentLanguage),["no","no","da","da","fi","sv","en"]);
});
test("incomplete translations may be saved but cannot be published, and a Swedish issuer requires registration",async()=>{
  const f=fixture(),d=multilingual();
  delete d.translations.sv.fields.form_total;
  const draft=await f.save(d);
  await assert.rejects(f.run("PUBLISH",draft),/CREATOR_INVALID|TRANSLATION_INCOMPLETE/);
  assert.deepEqual(f.db.document_definitions[0].field_schema,{});
  const second=await f.save({...multilingual(),issuerDetails:{region:"SE",issuer:"Example",office:"Stockholm"}},draft);
  await assert.rejects(f.run("PUBLISH",second),/ISSUER_INVALID/);
});
test("a multilingual manual stages one reviewed PDF with translated headings at the same depth",async()=>{
  const f=fixture(),d={...design("MAN-01","MANUAL",[]),toc:true,brand:"travels",revision:"1.0",
    services:["ALL"],markets:["ALL"],audiences:["OPS"],language:"en",
    sections:[{title:"Arrival",body:"Check the time.",depth:0},{title:"At the hotel",body:"Check in.",depth:1}],
    translations:{sv:{title:"Ankomst",sections:[{title:"Ankomst",body:"Kontrollera tiden."},{title:"På hotellet",body:"Checka in."}]}}};
  const draft=await f.save(d);
  await assert.rejects(f.run("STAGE",draft),/TRANSLATION_REVIEW/);
  assert.equal(f.uploads.length,0);
  const staged=(await f.run("STAGE",await f.approve(draft.design,draft))).row;
  const published=(await f.run("PUBLISH",staged)).row;
  assert.deepEqual(published.receipt.editionIndex,{pages:{en:1,sv:3},checksum:createHash("sha256").update("%PDF").digest("hex")});
  assert.equal(f.uploads.length,1);
  const [sv]=f.pdfs.at(-1).editions;
  assert.equal(sv.title,"Ankomst");
  assert.equal(sv.layout.sections[1].depth,1);
  assert.equal(sv.layout.toc,true);
});
test("checkout sends a scoped verified document link only once, entirely from the confirmed cart and published C01",async()=>{
  const f=fixture(),calls=[],verified=[],stored=[];
  const d=withTables("C01",["passengers","flights"]);
  d.sections[1].repeat.required=true;
  await f.run("PUBLISH",await f.approve(d));
  attachOrder(f);
  f.db.customer_notifications=[];
  Object.assign(f.cart,{status:"Confirmed",email:"guest@example.test",payload:{...f.cart.payload,documentLanguage:"sv-SE",
    bookingReference:"TEST",payment:{status:"succeeded"}}});
  const services={...f,SITE_MAP:{support:"/help",documentFiller:"/fill"},APP_ROUTES:{myProfile:"/member"},
    EMAIL_PLATFORM:{siteUrl:"https://example.test"},text:(x,n)=>String(x??"").slice(0,n),auth:{elevate:fn=>fn},elevate:fn=>fn,
    loadBookingCartCore:async()=>({row:f.cart,cart:{}}),customTrigger:{runTrigger:async x=>calls.push(x)},
    secrets:{getSecretValue:async()=>"11111111-1111-4111-8111-111111111111"},
    renderDocumentPdf:async args=>{stored.push(args);return {size:4,sha256:"a".repeat(64),base64:"JVBERg=="};},
    verifyBytes:async(url,file)=>verified.push(file.sha256),
    storageCreateSignedReadUrl:async({path,bucket})=>{
      assert.equal(bucket,"skandi-private-assets");assert.match(path,/^booking-confirmations\/[a-f0-9]{64}\/[a-f0-9]{64}\.pdf$/);
      return {public:false,signedUrl:"https://example.test/pdf?token=short-lived"};
    }};
  Object.assign(services,core("bookingDocuments","prepareConfirmation,saveConfirmation,confirmationDownload,reservationEdition",services));
  const api=core("bookingConfirmationEmail","dispatchConfirmedBookingEmailCore",services);
  const send=()=>api.dispatchConfirmedBookingEmailCore({memberId:"member"},f.cart.cart_id);
  f.db.document_definitions[0].settings.requires_approval=true;
  await assert.rejects(send(),/APPROVAL_REQUIRED/);
  f.db.document_definitions[0].settings.requires_approval=false;
  f.cart.payload.documentLanguage="fi";
  await assert.rejects(send(),/LANGUAGE_UNAVAILABLE/);
  assert.equal(calls.length,0);
  f.cart.payload.documentLanguage="sv";
  const slices=f.cart.payload.airOrder.slices;
  f.cart.payload.airOrder.slices=[];
  await assert.rejects(send(),/DOCUMENT_BOOKING_ROWS_MISSING/);
  assert.equal(stored.length,0);
  assert.equal(f.db.customer_notifications.length,0);
  f.cart.payload.airOrder.slices=slices;
  assert.equal((await send()).status,"TRIGGER_ACCEPTED");
  assert.equal((await send()).status,"ALREADY_DISPATCH_REQUESTED");
  assert.equal(verified.length,1);
  assert.equal(stored[0].sections[0].text,"TEST");
  assert.match(stored[0].layout.sections[0].bodyHtml,/Efternamn.*Åberg &lt;i&gt;.*Örn/);
  assert.match(stored[0].layout.sections[1].bodyHtml,/Avgång.*SK100.*SK200.*SK300/);
  assert.equal(calls.length,1);
  const data=calls[0].payload;
  assert.equal(data.documentLanguage,"sv");
  assert.equal(data.documentTitle,"Bokningsbekräftelse");
  assert.equal(data.documentCenterUrl,"https://example.test/pdf?token=short-lived");
  assert.doesNotMatch(JSON.stringify(f.db.customer_notifications),/token=|base64/);
  assert.equal((await services.confirmationDownload(f.cart)).version,"1.1");
  assert.equal((await services.reservationEdition(f.cart,"BOOKING_CONFIRMATION",true)).layout.title,data.documentTitle);
});
test("finance C02 preview uses saved invoice facts, checks authorization and rejects a stale invoice",async()=>{
  const f=fixture();
  await f.run("PUBLISH",await f.approve(multilingual("C02")));
  f.db.invoices=[{id:randomUUID(),invoice_number:"INV001",currency:"SEK",total:123,updated_at:instant,payload:{documentLanguage:"sv"}}];
  const services={...f,...core("bookingDocuments","publishedBookingDefinition",f)};
  const api=core("financeControl","getFinanceInvoicePreviewCore",services);
  const input={id:f.db.invoices[0].id,updatedAt:instant,total:999};
  await assert.rejects(api.getFinanceInvoicePreviewCore(input),/FINANCE_ACCESS_DENIED/);
  f.session.apps.push({id:"finance-control"});
  await api.getFinanceInvoicePreviewCore(input);
  assert.equal(f.pdfs.at(-1).layout.language,"sv");
  assert.equal(f.pdfs.at(-1).sections[1].text,"123");
  await assert.rejects(api.getFinanceInvoicePreviewCore({...input,updatedAt:"old"}),/CHANGED/);
});

test("test booking renders the selected edition with sample facts only, leaving the author draft and storage untouched",async()=>{
  const f=fixture(),d=multilingual();
  d.sections[0].when={source:"hotel",op:"present"};
  const {bookingSources}=await f.run("LIST");
  assert.equal(bookingSources.hotel,"Hotel name");
  assert.ok(!Object.hasOwn(bookingSources,"passengers"));
  const sample={hotel:"Example Inn",reference:"EXAMPLE",total:"0"};
  const before=structuredClone(f.db);
  await f.run("DRAFT_PDF",{}, {language:"sv",design:d,sample});
  const args=f.pdfs.at(-1);
  assert.match(args.classification,/TEST/);
  assert.deepEqual(args.sections.map(s=>s.text),["EXAMPLE","0"]);
  assert.equal(args.layout.sections[0].title,"Resa");
  assert.doesNotMatch(JSON.stringify(args),/Intern anteckning|Example Inn|"when"/);
  await f.run("DRAFT_PDF",{}, {language:"sv",design:d,sample:{reference:"SECOND"}});
  assert.deepEqual(f.pdfs.at(-1).layout.sections,[]);
  for(const invalid of [null,[],{email:"someone"},{hotel:{}},{total:"1\n2"},{reference:"A".repeat(241)}]){
    await assert.rejects(f.run("DRAFT_PDF",{}, {design:d,sample:invalid}),/CREATOR_CONDITION/);
  }
  assert.deepEqual(f.db,before);
  assert.equal(f.uploads.length,0);
});

test("the published rule belongs to the primary document and is evaluated before pinning a translated copy",async()=>{
  const f=fixture(),d=multilingual();
  d.fields.push(field("hotel",{source:"hotel"}));
  d.translations.sv.fields.form_hotel={group:"Boende",label:"Hotellnamn"};
  d.sections[0].when={source:"hotel",op:"present"};
  d.translations.sv.sections[0].when={source:"hotel",op:"missing"};
  await f.run("PUBLISH",await f.approve(d));
  const def=f.db.document_definitions[0];
  f.cart.payload={documentLanguage:"sv-SE",passengers:[{name:"Private person"}],payment:{secret:"Private key"}};
  const empty=f.bookingEdition(def,f.cart);
  assert.equal(empty.layout.sections.length,0);
  assert.doesNotMatch(JSON.stringify(empty),/Kontrollera|Private person|Private key|"when"/);
  f.cart.payload.stayBooking={accommodation:{name:"Sample Lodge"}};
  const complete=f.bookingEdition(def,f.cart);
  assert.equal(complete.layout.sections[0].title,"Resa");
  assert.deepEqual(complete.fields.at(-1),{key:"form_hotel",label:"Hotellnamn",text:"Sample Lodge"});
  delete f.cart.payload.stayBooking;
  await f.createControlledDocumentCore({code:"C01",bookingId:f.cart.cart_id,sample:{hotel:"Injected"}});
  const doc=f.db.document_instances.at(-1);
  f.cart.dc_hotel="Saved lodging";
  await f.createControlledDocumentCore({code:"C01",bookingId:f.cart.cart_id});
  assert.deepEqual(doc.live_payload.form.schema.layout.sections,[]);
  assert.doesNotMatch(JSON.stringify(doc.live_payload),/Kontrollera|Injected/);
  assert.equal(f.db.document_instances.at(-1).live_payload.fields.form_hotel,"Saved lodging");
  const {reservationEdition}=core("bookingDocuments","reservationEdition",f);
  const reservation=await reservationEdition({cart_id:f.cart.cart_id,booking_reference:"ABCD"},"BOOKING_CONFIRMATION");
  assert.equal(reservation.fields.at(-1).text,"Saved lodging");
  assert.equal(reservation.layout.sections.length,1);
});

test("conditions never grant access to booking data on staff, signed or non-manager workflows",async()=>{
  const f=fixture(),d={...design("PA01","FORM",[field("answer",{audience:"customer"})]),booking:true};
  d.sections[0].when={source:"transfer",op:"present"};
  await assert.rejects(f.save({...d,signature:true}),/CREATOR_CONDITION/);
  await assert.rejects(f.save({...d,code:"STAFF",booking:false}),/CREATOR_CONDITION/);
  await f.run("PUBLISH",await f.save(d));
  f.session.isSystemAdmin=false;f.session.permissionKeys=["document-control"];
  await assert.rejects(f.createControlledDocumentCore({code:"PA01",bookingId:f.cart.cart_id}),/DOCUMENT_CONTROL_ACCESS_REQUIRED/);
  assert.equal(f.db.document_instances.length,0);
});

test("only approved booking leaves, operators and decimal thresholds can drive conditional content",async()=>{
  const f=fixture();
  const facts=f.documentFacts({total:0,payload:{stayBooking:{rooms:[{roomName:"Studio"}]},
    transfer:{name:"Shared transfer"},airOrder:{slices:[{segments:[{flightNumber:"123",origin:{iataCode:"ARN"}}]}]},
    payment:{status:{card:"not a scalar"}},carBooking:{car:{name:"x".repeat(241)}}}});
  assert.equal(facts.origin,"ARN");assert.equal(facts.flight,"123");assert.equal(facts.room,"Studio");
  assert.equal(facts.payment,"");assert.equal(facts.car,"");
  const projection=f.bookingProjection({properties:{start:{bookingSource:"origin"}},layout:{sections:[{when:{source:"room"}}]}});
  assert.match(projection,/dc_origin:payload->airOrder->slices->0->segments->0->origin->iataCode/);
  assert.match(projection,/dc_roomalternative:payload->stayBooking->rooms->0->roomName/);
  assert.equal(f.bookingProjection({properties:{ref:{bookingSource:"reference"}}}),"");
  assert.doesNotMatch(projection,/passenger|email|phone|security|card|payment|hotel/i);
  const show=(source,op,value)=>f.resolveBookingSections({sections:[{when:{source,op,value}}]},facts).sections.length;
  assert.equal(show("total","above","0"),0);
  assert.equal(show("total","below","0.01"),1);
  assert.equal(show("transfer","equals","SHARED transfer"),1);
  assert.equal(show("hotel","missing"),1);
  assert.equal(show("total","present"),1);
  for(const args of [["passengers","present"],["constructor","missing"],["hotel","above","2"],
    ["hotel","contains","hotel"],["total","above","1e3"],["hotel","equals",""]]){
    assert.throws(()=>show(...args),/CREATOR_CONDITION/);
  }
});

test("approval follows the signed-in author and isolates changed paragraphs and labels",async()=>{
  const f=fixture(),d=multilingual();
  d.sections[0].bodyHtml="<p>Before travel</p><p>Keep this receipt.</p>";
  d.translations.sv.sections[0].bodyHtml="<p>Inför resan</p><p>Spara kvittot.</p>";
  d.translations.sv.approved=true;
  d.reviews={sv:{by:"XX1234"}};
  const draft=await f.save(d);
  assert.equal(draft.translationReview.sv.state,"review");
  await assert.rejects(f.run("PUBLISH",draft),/DOCUMENT_TRANSLATION_REVIEW/);
  await assert.rejects(f.run("SAVE",draft,{design:d,approveLanguages:["sv"],confirmed:false}),/DOCUMENT_TRANSLATION_REVIEW/);
  f.session.profile.skId="TE4321";
  await assert.rejects(f.approve(d,draft),/CREATOR_ACCESS/);
  f.session.profile.skId="TE1234";
  const signed=await f.approve(draft.design,draft);
  const sv=signed.translationReview.sv;
  assert.equal(sv.by,"TE1234");
  assert.ok(Date.parse(sv.at));
  assert.equal(sv.approved,sv.total);
  await assert.rejects(f.approve(d,draft),/DOCUMENT_CHANGED_RELOAD/);
  const next=structuredClone(signed.design);
  next.sections[0].bodyHtml="<p>Before travel</p><p>Keep both receipts.</p>";
  const edited=await f.save(next,signed),report=edited.translationReview.sv;
  const key="section/"+next.sections[0].reviewId+"/body";
  assert.equal(report.state,"outdated");
  assert.equal(report.changed,1);
  assert.equal(report.approved,report.total-1);
  assert.equal(report.flags[key],"outdated");
  assert.deepEqual(report.paragraphChanges[key],[1]);
  await assert.rejects(f.run("PUBLISH",edited),/DOCUMENT_TRANSLATION_REVIEW/);
  assert.deepEqual(f.db.document_definitions[0].field_schema,{});
  next.translations.sv.sections[0].bodyHtml="<p>Inför resan</p><p>Spara båda kvittona.</p>";
  const revised=await f.approve(next,edited);
  next.translations.sv.fields.form_reference.label="Bokningsreferens";
  const relabelled=await f.save(next,revised);
  assert.equal(relabelled.translationReview.sv.flags["field/form_reference/label"],"review");
  assert.equal(relabelled.translationReview.sv.flags[key],"approved");
  await assert.rejects(f.run("PUBLISH",relabelled),/DOCUMENT_TRANSLATION_REVIEW/);
  await f.run("PUBLISH",await f.approve(next,relabelled));
  assert.doesNotMatch(JSON.stringify(f.db.document_definitions[0].field_schema),/reviewId|TE1234|translationReview|approved|XX1234/);
});

test("holding a draft language excludes it from delivery and preserves it for the next revision",async()=>{
  const f=fixture(),d=multilingual();
  d.translations.fi={title:"Kesken",sections:[],fields:{},hold:true};
  const draft=await f.approve(d);
  assert.equal(draft.translationStatus.fi,"held");
  await assert.rejects(f.approve(draft.design,draft,"fi"),/DOCUMENT_TRANSLATION_INCOMPLETE/);
  const {row:live}=await f.run("PUBLISH",draft);
  const def=f.db.document_definitions[0];
  assert.deepEqual(Object.keys(def.field_schema.layout.translations),["sv"]);
  assert.doesNotMatch(JSON.stringify(def),/Kesken/);
  f.cart.payload={language:"fi-FI"};
  assert.throws(()=>f.bookingEdition(def,f.cart),/LANGUAGE_UNAVAILABLE/);
  const {row:next}=await f.run("REVISE",live);
  assert.equal(next.design.translations.fi.title,"Kesken");
  assert.equal(next.design.translations.fi.hold,true);
  assert.equal(next.translationReview.sv.state,"approved");
  const resume=structuredClone(next.design);
  delete resume.translations.fi.hold;
  const active=await f.save(resume,next);
  await assert.rejects(f.run("PUBLISH",active),/CREATOR_INVALID|TRANSLATION_INCOMPLETE/);
  assert.deepEqual(Object.keys(def.field_schema.layout.translations),["sv"]);
});

test("reordering sections keeps the reviews and a change to choices only affects those choices",async()=>{
  const f=fixture(),d=multilingual();
  d.fields.push(field("meal",{type:"choice",options:["Yes","No"]}));
  d.translations.sv.fields.form_meal={label:"Måltid",group:"Resa",options:["Ja","Nej"]};
  d.sections.push({title:"Travel",body:"Departure"});
  d.translations.sv.sections.push({title:"Resa",body:"Avresa"});
  const row=await f.approve(d),edit=structuredClone(row.design);
  edit.sections.reverse();
  edit.translations.sv.sections.reverse();
  edit.fields.at(-1).options.reverse();
  const result=await f.save(edit,row),sv=result.translationReview.sv;
  assert.equal(sv.flags["field/form_meal/options"],"outdated");
  assert.equal(sv.approved,sv.total-1);
  assert.equal(sv.changed,1);
});


test("approval is independent for each language even when both editions are complete",async()=>{
  const f=fixture(),d=multilingual();
  d.translations.da={title:"Bookingbekræftelse",sections:[{title:"Rejse",body:"Kontrollér din booking."}],
    fields:{form_reference:{group:"Rejse",label:"Bookingnummer"},form_total:{group:"Pris",label:"I alt"},
      form_private:{group:"Internt",label:"Intern note"}}};
  const first=await f.approve(d);
  assert.equal(first.translationReview.sv.state,"approved");
  assert.equal(first.translationReview.da.state,"review");
  await assert.rejects(f.run("PUBLISH",first),/TRANSLATION_REVIEW/);
  const both=await f.approve(first.design,first,"da");
  const next=structuredClone(both.design);
  next.title="Travel confirmation";
  const stale=await f.save(next,both);
  assert.equal(stale.translationReview.da.changed,1);
  assert.equal(stale.translationReview.sv.changed,1);
  const signed=await f.approve(stale.design,stale,"da");
  assert.equal(signed.translationReview.da.state,"approved");
  assert.equal(signed.translationReview.sv.state,"outdated");
  await assert.rejects(f.run("PUBLISH",signed),/TRANSLATION_REVIEW/);
  await f.run("PUBLISH",await f.approve(signed.design,signed));
  f.cart.payload={language:"dk"};
  assert.equal(f.bookingEdition(f.db.document_definitions[0],f.cart).layout.title,"Bookingbekræftelse");
});

function governed(){
  const f=fixture();
  const actor=(skId,departmentId="ops",admin=false)=>({profile:{skId,departmentId,department:"Operations"},
    authorized:true,isSystemAdmin:admin,permissionKeys:["policies","documents.manage"],apps:[{id:"docunet-admin"}]});
  for(const id of ["TE1234","QA1234","OT1234"])f.peers.set(id,actor(id));
  f.peers.set("HR1234",actor("HR1234","hr"));
  f.become=id=>Object.assign(f.session,structuredClone(f.peers.get(id)));
  f.become("TE1234");
  f.submit=async row=>(await f.run("SUBMIT",row,{reviewer:"qa1234",comment:"Check this release"})).row;
  f.accept=async row=>{
    const pending=await f.submit(row);
    f.become("QA1234");
    await f.run("APPROVE",pending,{assigned:true,comment:"Ready for release"});
    f.become("TE1234");
    return (await f.run("OPEN",row)).row;
  };
  return f;
}
const bookingTemplate=()=>({...multilingual(),translations:{}});

test("review is scoped to the named department reviewer, locks the exact draft and excludes private and held content",async()=>{
  const f=governed(),d=bookingTemplate();
  d.translations.fi={hold:true,title:"Not for reviewer",sections:[],fields:{}};
  d.approval=true;
  const draft=await f.save(d);
  await assert.rejects(f.run("SUBMIT",draft,{reviewer:"TE1234"}),/SELF_APPROVAL/);
  await assert.rejects(f.run("SUBMIT",draft,{reviewer:"HR1234"}),/REVIEWER/);
  await assert.rejects(f.run("SUBMIT",draft,{reviewer:"XX1234"}),/REVIEWER/);
  const pending=await f.submit(draft);
  assert.equal(pending.status,"IN_REVIEW");
  await assert.rejects(f.save(d,pending),/CHANGED_RELOAD/);
  await assert.rejects(f.run("PUBLISH",pending),/APPROVAL_REQUIRED/);
  await assert.rejects(f.run("APPROVE",pending,{assigned:true}),/CREATOR_ACCESS/);
  f.become("OT1234");
  assert.equal((await f.run("LIST")).inbox.length,0);
  await assert.rejects(f.run("OPEN",pending,{assigned:true}),/CREATOR_ACCESS/);
  f.become("QA1234");
  const register=await f.run("LIST");
  assert.equal(register.rows.length,0);
  assert.equal(register.inbox[0].id,draft.id);
  await assert.rejects(f.run("OPEN",pending),/CREATOR_ACCESS/);
  const assigned=(await f.run("OPEN",pending,{assigned:true})).row;
  assert.equal(assigned.assigned,true);
  assert.doesNotMatch(JSON.stringify([assigned,register]),/fingerprint|Not for reviewer/);
  await f.run("PDF",pending,{assigned:true});
  await assert.rejects(f.run("PUBLISH",pending,{assigned:true}),/CREATOR_ACCESS/);
  await assert.rejects(f.run("RETURN",pending,{assigned:true,comment:"  "}),/REVIEW_NOTE/);
  const {row:commented}=await f.run("COMMENT",pending,{assigned:true,comment:"Which version?"});
  await assert.rejects(f.run("APPROVE",pending,{assigned:true}),/CHANGED_RELOAD/);
  await f.run("RETURN",commented,{assigned:true,comment:"Change the title"});
  await assert.rejects(f.run("OPEN",pending,{assigned:true}),/CREATOR_ACCESS/);
  f.become("TE1234");
  const returned=(await f.run("OPEN",pending)).row;
  assert.equal(returned.status,"DRAFT");
  assert.equal(returned.flow.events.at(-1).comment,"Change the title");
  const saved=await f.save({...d,title:"New title",flow:{}},returned);
  await assert.rejects(f.run("PUBLISH",saved),/APPROVAL_REQUIRED/);
  const approved=await f.accept(saved);
  assert.equal(approved.status,"APPROVED");
  assert.equal(approved.flow.events.at(-1).by,"QA1234");
  await assert.rejects(f.save(d,approved),/CHANGED_RELOAD/);
  f.peers.get("QA1234").profile.departmentId="other";
  await assert.rejects(f.run("PUBLISH",approved),/CREATOR_REVIEWER/);
  f.peers.get("QA1234").profile.departmentId="ops";
  const {row:published}=await f.run("PUBLISH",approved);
  const def=f.db.document_definitions[0];
  assert.equal(def.settings.requires_approval,true);
  assert.doesNotMatch(JSON.stringify(def),/QA1234|Change the title|Not for reviewer/);
  const {row:revision}=await f.run("REVISE",published);
  assert.equal(revision.flow.required,true);
  await assert.rejects(f.run("PUBLISH",revision),/APPROVAL_REQUIRED/);
  const {history}=await f.run("HISTORY",revision);
  assert.deepEqual(history.map(v=>v.id),[revision.id,published.id]);
  assert.deepEqual(history[1].events.map(e=>e.action),["CREATE","SUBMIT","COMMENT","RETURN","SUBMIT","APPROVE","PUBLISH"]);
  const previous=await f.run("HISTORY",revision,{versionId:published.id});
  assert.equal(previous.design.title,"New title");
  assert.equal(previous.design.translations.fi,undefined);
  await assert.rejects(f.run("HISTORY",revision,{versionId:randomUUID()}),/CREATOR_ACCESS/);
});

test("approval cannot survive source mutation, a recall or a change to the destination",async()=>{
  const f=governed(),d=bookingTemplate(),draft=await f.save(d);
  const approved=await f.accept(draft);
  const p=f.db.document_templates[0].payload;
  p.design.title="Changed after approval";
  await assert.rejects(f.run("PUBLISH",approved),/CHANGED_RELOAD/);
  p.design.title=d.title;
  p.design=Object.fromEntries(Object.entries(p.design).reverse());
  const {row:recalled}=await f.run("RECALL",approved);
  assert.equal(recalled.status,"DRAFT");
  await assert.rejects(f.run("PUBLISH",recalled),/APPROVAL_REQUIRED/);
  const second=await f.accept(recalled);
  f.db.document_definitions[0].template_version="3.1";
  await assert.rejects(f.run("PUBLISH",second),/CHANGED_RELOAD/);
  assert.deepEqual(f.db.document_definitions[0].field_schema,{});
});

test("scheduled releases recheck authorization, respect cancellation and publish only once",async()=>{
  const f=governed(),d=bookingTemplate();
  const approved=await f.accept(await f.save(d));
  await assert.rejects(f.run("SCHEDULE",approved,{runAt:"2026-02-29"}),/RELEASE_DATE/);
  const schedule=async row=>(await f.run("SCHEDULE",row,{runAt:"2099-01-01"})).row;
  const pending=await schedule(approved);
  assert.equal(pending.status,"SCHEDULED");
  await assert.rejects(f.run("PUBLISH",pending),/APPROVAL_REQUIRED/);
  assert.equal((await f.runDocumentReleaseSchedule()).published,0);
  const {row:cancelled}=await f.run("UNSCHEDULE",pending);
  assert.equal(cancelled.status,"APPROVED");
  assert.equal((await f.runDocumentReleaseSchedule()).published,0);
  await schedule(cancelled);
  const due=()=>{f.db.document_templates[0].payload.flow.runAt="2025-01-01";};
  due();
  f.peers.get("TE1234").permissionKeys=["policies"];
  await assert.rejects(f.runDocumentReleaseSchedule(),/SCHEDULE_FAILED/);
  assert.deepEqual(f.db.document_definitions[0].field_schema,{});
  const failed=(await f.run("OPEN",approved)).row;
  assert.equal(failed.flow.events.at(-1).action,"RELEASE_FAILED");
  f.peers.get("TE1234").permissionKeys.push("documents.manage");
  await schedule(failed);due();
  // No interactive staff session is available inside a scheduled job.
  f.session.isSystemAdmin=false;f.session.permissionKeys=[];f.session.profile={};
  assert.equal((await f.runDocumentReleaseSchedule()).published,1);
  assert.equal((await f.runDocumentReleaseSchedule()).published,0);
  assert.equal(f.db.document_definitions[0].field_schema.layout.creator,approved.id);
  assert.equal(f.db.document_templates[0].status,"PUBLISHED");
});

test("future, expired and withdrawn versions cannot supply new bookings. Saved copies stay pinned",async()=>{
  const f=governed(),d=bookingTemplate();
  const future=await f.save({...d,effectiveDate:"2099-01-02"});
  await assert.rejects(f.run("PUBLISH",future),/RELEASE_DATE/);
  const old=await f.save({...d,expiresOn:"2025-01-02"},future);
  await assert.rejects(f.run("PUBLISH",old),/RELEASE_DATE/);
  const {row:live}=await f.run("PUBLISH",await f.save({...d,expiresOn:"2099-01-01"},old));
  const def=f.db.document_definitions[0],layout=def.field_schema.layout;
  assert.equal(f.templateAvailable(layout,"2099-01-01"),false);
  await f.createControlledDocumentCore({code:"C01",bookingId:"TEST-01"});
  const pinned=structuredClone(f.db.document_instances[0]);
  const {row:withdrawn}=await f.run("WITHDRAW",live,{comment:"Replace with new revision"});
  assert.equal(withdrawn.status,"WITHDRAWN");
  assert.throws(()=>f.bookingEdition(def,f.cart),/DOCUMENT_RELEASE_CLOSED/);
  await assert.rejects(f.createControlledDocumentCore({code:"C01",bookingId:"TEST-01"}),/DOCUMENT_RELEASE_CLOSED/);
  assert.deepEqual(f.db.document_instances,[pinned]);
  const {row:replacement}=await f.run("REVISE",withdrawn);
  await f.run("PUBLISH",replacement);
  assert.equal(f.templateAvailable(def.field_schema.layout),true);
  assert.deepEqual(f.db.document_instances,[pinned]);
});


test("a governed manual must be approved before staging, then the job publishes only its registered DocuNet revision",async()=>{
  const f=governed(),d={...design("MAN-01","MANUAL",[]),revision:"1.0",
    services:["ALL"],markets:["ALL"],audiences:["OPS"],requiresAcknowledgement:true};
  const pending=await f.submit(await f.save(d));
  await assert.rejects(f.run("STAGE",pending),/APPROVAL_REQUIRED/);
  assert.equal(f.uploads.length,0);
  f.become("QA1234");
  await f.run("APPROVE",pending,{assigned:true});
  f.become("TE1234");
  const {row:approved}=await f.run("OPEN",pending);
  await assert.rejects(f.run("SCHEDULE",approved,{runAt:"2099-01-01"}),/REVIEW_STATE/);
  const {row:staged}=await f.run("STAGE",approved);
  assert.equal(f.uploads[0].metadata.requiresAcknowledgement,true);
  await f.run("SCHEDULE",staged,{runAt:"2099-01-01"});
  f.db.document_templates[0].payload.flow.runAt="2025-01-01";
  assert.equal((await f.runDocumentReleaseSchedule()).published,1);
  assert.equal(f.net.revision.status,"PUBLISHED");
  const {row:published}=await f.run("OPEN",pending);
  assert.equal(published.receipt.revisionId,staged.receipt.revisionId);
  assert.equal(published.receipt.destination,"DocuNet");
});

test("archiving a private draft cannot activate, reopen or submit it",async()=>{
  const f=governed(),d=bookingTemplate();
  const draft=await f.save(d);
  const {row}=await f.run("ARCHIVE",draft,{comment:"Duplicate draft"});
  assert.equal(row.status,"ARCHIVED");
  await assert.rejects(f.run("PUBLISH",row),/REVIEW_STATE/);
  await assert.rejects(f.submit(row),/REVIEW_STATE/);
  await assert.rejects(f.save(d,row),/CHANGED_RELOAD/);
  assert.deepEqual(f.db.document_definitions[0].field_schema,{});
});

test("body size and section targets survive publication and localize by the same stable key",async()=>{
  const f=fixture(),d={...design("QA91","REPORT",[field("note")]),brand:"travels",issuerDetails:{fontSize:13}};
  d.sections=[{title:"Introduction",bodyHtml:'<p>Read <a href="#ref-arrivals">Arrivals</a>.</p>'},
    {title:"Arrivals",body:"Read the current instructions.",anchor:"ref-arrivals"}];
  for(const fontSize of [8,17,11.5,"12"])await assert.rejects(f.save({...d,issuerDetails:{fontSize}}),/DOCUMENT_FONT_SIZE/);
  await assert.rejects(f.save({...d,sections:[d.sections[1],d.sections[1]]}),/CREATOR_REFERENCE/);
  const saved=await f.save(d);
  assert.equal(saved.design.recipient,"");
  assert.equal(saved.design.issuerDetails.fontSize,13);
  const broken=await f.save({...d,sections:[d.sections[0]]},saved);
  await assert.rejects(f.run("PUBLISH",broken),/CREATOR_REFERENCE/);
  d.sections.reverse();
  const restored=await f.save(d,broken);
  await f.run("PUBLISH",restored);
  const schema=f.db.document_definitions.find(r=>r.code==="QA91").field_schema;
  assert.equal(schema.layout.letterhead.fontSize,13);
  assert.equal(schema.layout.sections[0].anchor,"ref-arrivals");
  assert.match(schema.layout.sections[1].bodyHtml,/#ref-arrivals/);
  assert.doesNotMatch(JSON.stringify(schema),/reviewId/);
  const html=f.editionHtml({code:"QA91",version:1,layout:schema.layout,fields:[]});
  assert.match(html,/13pt/);assert.match(html,/id="ref-arrivals"/);assert.match(html,/href="#ref-arrivals"/);
  const other=structuredClone(d);other.code="QA92";
  other.translations={sv:{title:"Rapport",header:{},fields:{form_note:{label:"Namn",group:"Detaljer"}},
    sections:[{title:"Ankomst",anchor:"ref-other",body:"Läs instruktionerna."},{title:"Inledning",bodyHtml:'<a href="#ref-arrivals">Ankomst</a>'}]}};
  const copy=await f.save(other);
  assert.equal(copy.design.translations.sv.sections[0].anchor,"ref-arrivals");
});

test("reference search projects active policy URLs and the current DocuNet viewer list without credentials",async()=>{
  let views=0;
  const f=fixture({EMAIL_PLATFORM:{siteUrl:"https://example.test"},SITE_MAP:{docunet:"/staff/reader"},
    listPolicyDocumentsCore:async()=>({policies:[
      {title:"Terms",documentId:"EX",slug:"terms",route:"/policies?slug=terms",status:"Published",active:true,scope:"external"},
      {title:"Draft",documentId:"D",slug:"draft",status:"Draft",active:true,scope:"external"},
      {title:"Withdrawn",slug:"expired",status:"Published",active:false,scope:"external"},
      {title:"Badge",documentId:"IN",slug:"badge",route:"/staff/policy?slug=badge",status:"Published",active:true,scope:"internal"}
    ]}),
    getDocuNetViewerBootstrapCore:async()=>{views++;return {documents:[{id:"manual-id",title:"Guide",code:"M",signedUrl:"secret",revisionId:"private"}]};}});
  assert.equal((await f.run("LIST")).layoutTools,true);
  const published=await f.run("REFERENCES");
  assert.deepEqual(published.documents.map(d=>d.href),["https://example.test/policies?slug=terms"]);
  assert.equal(views,0);
  const staff=await f.run("REFERENCES",{},{staff:true});
  assert.deepEqual(staff.documents.map(d=>d.code),["EX","IN","M"]);
  assert.equal(staff.documents.at(-1).href,"https://example.test/staff/reader?documentId=manual-id");
  assert.doesNotMatch(JSON.stringify(staff),/signedUrl|secret|private/);
  assert.equal(views,1);
});

test("DC-03 design choices and field positions are pinned with the reviewed template and filtered for members",async()=>{
  const f=fixture(),{designProfiles}=await f.run("LIST");
  assert.deepEqual(Object.keys(designProfiles),["corporate","regulatory","operational","form","agreement","commercial","financial","certificate"]);
  const d={...design("PA01","FORM",[
    field("guardian",{audience:"customer",afterSection:"ref-journey"}),
    field("handover",{group:"Internal checks",afterSection:"start"})]),
    booking:true,signature:true,approval:true,brand:"travels",profile:"form",style:"form",issuerDetails:{region:"US",issuer:"Sample",office:"Example office",contact:"test@example.test",fontSize:13}};
  d.sections=[{title:"Journey",anchor:"ref-journey",bodyHtml:'<blockquote data-block="note" style="display:none">Check the itinerary.</blockquote>'},
    {title:"Return",body:"Return the form."}];
  await assert.rejects(f.save({...d,profile:"__proto__"}),/CREATOR_LETTERHEAD/);
  await assert.rejects(f.save({...d,sections:[]}),/CREATOR_FIELD_POSITION/);
  await assert.rejects(f.save({...d,signature:false,sections:[{...d.sections[0],when:{source:"hotel",op:"present"}}]}),/CREATOR_FIELD_POSITION/);
  const draft=await f.save(d);
  assert.equal(draft.design.profile,"form");
  assert.equal(draft.design.issuerDetails.fontSize,13);
  assert.equal(draft.design.recipient,"");
  await f.run("PUBLISH",draft);
  await f.createControlledDocumentCore({code:d.code,bookingId:"TEST-01"});
  const doc=f.db.document_instances[0],args={bookingId:"TEST-01",documentId:doc.id};
  const schema=doc.live_payload.form.schema;
  assert.equal(schema.layout.grid.form_handover.afterSection,"start");
  assert.equal(schema.layout.profile,"form");
  const {definition}=await f.getDocumentFillerPayloadCore(args);
  assert.equal(definition.layout.grid.form_guardian.afterSection,"ref-journey");
  assert.equal(definition.layout.profile,"form");
  assert.equal(definition.instructions[0].bodyHtml,'<blockquote data-block="note">Check the itinerary.</blockquote>');
  assert.doesNotMatch(JSON.stringify(definition),/Internal checks|form_handover|creator/);
  assert.ok(doc.requires_approval&&doc.requires_signature);
});

test("approved language uses source answer anchors, its own block text and only visible booking values",async()=>{
  const f=fixture(),d=multilingual();
  Object.assign(d,{style:"form",brand:"travels",profile:"form"});
  const sv=d.translations.sv;
  d.sections[0].anchor="ref-trip";
  d.sections[0].bodyHtml='<blockquote data-block="important">Check the itinerary.</blockquote>';
  sv.sections[0].bodyHtml='<blockquote data-block="important">Kontrollera resan.</blockquote>';
  sv.sections[0].anchor="ref-override";
  d.fields[0].afterSection="ref-trip";
  d.fields[1].afterSection="start";
  sv.fields.form_reference.afterSection="start";
  await f.run("PUBLISH",await f.approve(d));
  f.cart.payload={documentLanguage:"sv-SE"};
  const delivery=f.bookingEdition(f.db.document_definitions[0],f.cart);
  assert.equal(delivery.layout.grid.form_reference.afterSection,"ref-trip");
  assert.equal(delivery.layout.sections[0].anchor,"ref-trip");
  const html=f.editionHtml(delivery);
  assert.doesNotMatch(html,/sk-band|border-top:12px solid #022e64/);
  assert.match(html,/Totalt[\s\S]+data-block="important"[\s\S]+Kontrollera resan[\s\S]+Bokningsnummer/);
  assert.doesNotMatch(html,/Intern anteckning|Check the itinerary|ref-override/);
});

function withTables(code="C01",keys=["passengers","flights","hotels","items"]){
  const d=multilingual(code);
  const columns={passengers:["family","given"],flights:["flight","origin","destination","departure"],hotels:["hotel","rooms","checkIn"],items:["title","quantity"]};
  d.sections=keys.map(source=>({title:source,format:"heading",body:"",repeat:{source,columns:columns[source],required:false}}));
  d.translations.sv.sections=keys.map(k=>({title:"SV "+k,body:"",repeat:{source:"untrusted"}}));
  return d;
}
function attachOrder(f){
  const leg=(n,from,to)=>({id:n,marketingFlightNumber:n,marketingCarrier:{iataCode:"SK"},origin:{iataCode:from},destination:{iataCode:to},
    departingAt:"2026-12-31T11:15:00",passengers:[{email:"private@example.test"}]});
  f.db.booking_cart_items=[{cart_id:f.cart.cart_id,title:"Hotel & transfer",quantity:2,payload:{note:"PRIVATE"}},
    {cart_id:"another",title:"PRIVATE",quantity:7}];
  Object.assign(f.cart,{status:"Confirmed",updated_at:instant,payload:{
    documentLanguage:"sv-SE",passengers:[{givenName:"PRIVATE"}],payment:{token:"PRIVATE"},
    airOrder:{passengers:[{id:"p1",givenName:"Test",familyName:"Åberg <i>",email:"private@example.test",bornOn:"PRIVATE"},
      {id:"p2",givenName:"Other",familyName:"Örn",phoneNumber:"PRIVATE"}],
      slices:[{segments:[leg("100","ARN","CPH"),leg("200","CPH","JFK")]},{segments:[leg("300","JFK","ARN")]}]},
    stayBooking:{accommodation:{name:"Test Inn"},rooms:2,checkInDate:"2026-12-31",guests:[{givenName:"PRIVATE"}],estimatedCommissionAmount:91}
  }});
}
test("DC-04 tables use the same selected rows and labels at checkout, in pinned copies and on linked reservations",async()=>{
  const f=fixture(),d=withTables();
  attachOrder(f);
  const draft=await f.approve(d);
  assert.equal(draft.translationReview.sv.state,"approved");
  assert.equal(draft.design.translations.sv.sections[0].repeat.source,"passengers");
  await f.run("PUBLISH",draft);
  const bd=core("bookingDocuments","prepareConfirmation,reservationEdition",f);
  const result=await bd.prepareConfirmation(f.cart,"member","TEST-01");
  const sections=result.edition.layout.sections;
  assert.equal(sections.length,4);
  assert.match(sections[0].bodyHtml,/Efternamn.*Förnamn.*Åberg &lt;i&gt;.*Test.*Örn.*Other/);
  assert.match(sections[1].bodyHtml,/Avgång.*SK100.*ARN.*CPH.*2026-12-31 11:15<.*SK200.*JFK.*SK300.*ARN/);
  assert.match(sections[2].bodyHtml,/Test Inn.*<td>2<\/td>.*2026-12-31/);
  assert.match(sections[3].bodyHtml,/Hotel &amp; transfer.*<td>2<\/td>/);
  assert.doesNotMatch(JSON.stringify(sections),/PRIVATE|<i>|email|bornOn|repeat|phoneNumber|commission/i);
  const reservation=await bd.reservationEdition({cart_id:f.cart.cart_id,booking_reference:"TEST-01"},"BOOKING_CONFIRMATION");
  assert.deepEqual(reservation.layout.sections,sections);
  await f.createControlledDocumentCore({code:"C01",bookingId:f.cart.cart_id,rows:{passengers:[{given:"INJECT"}]}});
  const doc=f.db.document_instances[0];
  assert.deepEqual(doc.live_payload.form.schema.layout.sections,sections);
  await assert.rejects(f.getDocumentFillerPayloadCore({bookingId:f.cart.cart_id,documentId:doc.id}),/NOT_ACCESSIBLE/);
  doc.status="ISSUED";doc.issued_payload=structuredClone(doc.live_payload);doc.issued_at=instant;
  f.cart.payload.airOrder.passengers[0].givenName="PRIVATE";
  const member=await f.getDocumentFillerPayloadCore({bookingId:f.cart.cart_id,documentId:doc.id});
  assert.deepEqual(member.definition.instructions,sections);
  assert.doesNotMatch(JSON.stringify(member),/PRIVATE|INJECT|form_private/);
});

test("table reads use narrow, revision-checked projections across batches and never accept a different booking",async()=>{
  const f=fixture(),layout=withTables("C01",["passengers","flights"]);
  attachOrder(f);
  f.cart.payload.airOrder.passengers=Array.from({length:23},(_,i)=>({id:"p"+i,givenName:"Name"+i,familyName:"Omitted"}));
  layout.sections[0].repeat.columns=["given"];
  const calls=[];
  const read=async q=>{calls.push(q.query);return f.restRequest(q);};
  const {passengers,flights}=await f.loadBookingRows(layout,read,{cart:f.cart});
  assert.equal(passengers.length,23);assert.equal(flights.length,3);
  assert.deepEqual(passengers[22],{given:"Name22"});
  assert.ok(calls.every(q=>q.cart_id==="eq.TEST-01"&&!q.select.includes("familyName")&&encodeURIComponent(q.select).length<5200));
  await assert.rejects(f.loadBookingRows(layout,async()=>[{cart_id:"TEST-01",updated_at:"changed"}],{cart:f.cart}),/DOCUMENT_CHANGED_RELOAD/);
  await assert.rejects(f.loadBookingRows(layout,read,{context:{passengers:[{booking_id:"other"}]},bookingId:"mine"}),/DOCUMENT_BOOKING_REQUIRED/);
});

test("ALTEA uses its matching active records, keeps multiple hotels and avoids duplicate hotel components",async()=>{
  const f=fixture(),d=withTables();
  await f.run("PUBLISH",await f.approve(d));
  const {reservationEdition}=core("bookingDocuments","reservationEdition",f);
  const b={id:"mine",booking_reference:"ALTEA",currency:"USD",total:45};
  const context={passengers:[{booking_id:b.id,first_name:"Only",last_name:"Name",passport_last4:"PRIVATE"}],
    segments:[{booking_id:b.id,segment_type:"FLIGHT",origin:"ARN",destination:"OSL",flight_number:"SK101",start_date:"2026-12-31",start_time:"12:50:00+01:00",payload:{marketingCarrierCode:"SK"}},
      {booking_id:b.id,segment_type:"AIRPORT_TRANSFER",origin:"PRIVATE"},
      {booking_id:b.id,segment_type:"AIR",status:"HX",origin:"PRIVATE"},
      ...["North","South"].map(hotel_name=>({booking_id:b.id,segment_type:"HOTEL",hotel_name})),
      {booking_id:b.id,segment_type:"HOTEL",status:"CANCELLED",hotel_name:"PRIVATE"}],
    components:[{booking_id:b.id,component_type:"HOTEL",title:"Service",quantity:1,payload:{hotelName:"PRIVATE"}},
      {booking_id:b.id,component_type:"TRANSFER",status:"REMOVED",title:"PRIVATE"}]};
  const result=await reservationEdition(b,"BOOKING_CONFIRMATION",true,context);
  const html=f.editionHtml(result);
  assert.match(html,/Name.*Only.*SK101.*ARN.*OSL.*2026-12-31 12:50 \+01:00.*North.*South.*Service/s);
  assert.doesNotMatch(html,/PRIVATE|SKSK101/);
  assert.match(html,/<th scope="col" style="[^"]*background:#e8eff7">Flight<\/th>/);
});

test("booking tables validate permissions, row limits, approved columns, conditions and language review",async()=>{
  const f=fixture(),d=withTables("C01",["passengers"]);
  const forbidden=["__proto__","constructor","passport","email","givenName","payload->email"];
  for(const col of forbidden){
    const bad=structuredClone(d);bad.sections[0].repeat.columns=[col];
    await assert.rejects(f.save(bad),/CREATOR_BOOKING_TABLE/);
  }
  const invalid=structuredClone(d);invalid.sections[0].repeat.rows=[{family:"NOT STORED"}];
  await assert.rejects(f.save(invalid),/CREATOR_BOOKING_TABLE/);
  await assert.rejects(f.save({...d,signature:true}),/CREATOR_BOOKING_TABLE/);
  await assert.rejects(f.save({...d,kind:"REPORT",code:"CUSTOM",booking:false}),/CREATOR_BOOKING_TABLE/);
  const draft=await f.approve(d);
  Object.assign(d,structuredClone(draft.design));
  d.sections[0].repeat.columns=["given"];
  const changed=await f.save(d,draft);
  assert.equal(changed.translationReview.sv.state,"outdated");
  d.sections[0].repeat.required=true;
  d.sections[0].when={source:"hotel",op:"present"};
  await f.run("PUBLISH",await f.approve(d,changed));
  const {prepareConfirmation}=core("bookingDocuments","prepareConfirmation",f);
  f.cart.payload={documentLanguage:"sv-SE"};
  assert.deepEqual((await prepareConfirmation(f.cart,"member","REF")).edition.layout.sections,[]);
  f.cart.payload.stayBooking={accommodation:{name:"Hotel"}};
  await assert.rejects(prepareConfirmation(f.cart,"member","REF"),/DOCUMENT_BOOKING_ROWS_MISSING/);
  f.cart.payload.stayBooking.guests=[{givenName:"Guest",familyName:"Hidden",bornOn:"Hidden"}];
  const hotel=await prepareConfirmation(f.cart,"member","REF");
  assert.match(hotel.edition.layout.sections[0].bodyHtml,/Guest/);
  assert.doesNotMatch(JSON.stringify(hotel),/Hidden/);
  f.cart.payload.stayBooking.guests=Array.from({length:150},()=>({givenName:"Guest"}));
  await assert.rejects(prepareConfirmation(f.cart,"member","REF"),/DOCUMENT_BOOKING_ROWS_LIMIT/);
});

test("tables alone need a document manager and sample rows are validated, conditional and ephemeral",async()=>{
  const f=fixture();
  const d={...design("PA01","FORM",[field("answer",{audience:"customer"})]),booking:true};
  d.sections=withTables("C01",["flights"]).sections;
  const pre=structuredClone(f.db);
  await f.run("DRAFT_PDF",{}, {design:d,sample:{},sampleRows:{flights:[{origin:"Test1"},{origin:"Test2"}]}});
  assert.match(f.pdfs.at(-1).layout.sections[0].bodyHtml,/Test1.*Test2/);
  assert.deepEqual(f.db,pre);
  for(const sampleRows of [{flights:[{email:"PRIVATE"}]},{passengers:[]},{flights:[{origin:{name:"wrong"}}]},{flights:Array(13).fill({})}])
    await assert.rejects(f.run("DRAFT_PDF",{}, {design:d,sample:{},sampleRows}),/CREATOR_BOOKING_TABLE/);
  const saved=await f.save(d);
  assert.doesNotMatch(JSON.stringify(saved),/Test1|Test2/);
  await f.run("PUBLISH",saved);
  f.session.isSystemAdmin=false;f.session.permissionKeys=["document-control"];
  await assert.rejects(f.createControlledDocumentCore({code:"PA01",bookingId:f.cart.cart_id}),/DOCUMENT_CONTROL_ACCESS_REQUIRED/);
  assert.equal(f.db.document_instances.length,0);
});

test("the finance invoice preview uses its saved service lines and never uses submitted rows or the cart",async()=>{
  const f=fixture(),d=withTables("C02",["items","passengers"]);
  attachOrder(f);
  await f.run("PUBLISH",await f.approve(d));
  f.db.invoices=[{id:randomUUID(),invoice_number:"INV02",currency:"SEK",total:120,updated_at:instant,payload:{documentLanguage:"sv"},
    line_items:[{description:"Invoice line",quantity:3,cost:"PRIVATE"},{description:"Second line",quantity:1}]}];
  f.session.apps.push({id:"finance-control"});
  const api=core("financeControl","getFinanceInvoicePreviewCore",{...f,...core("bookingDocuments","publishedBookingDefinition",f)});
  await api.getFinanceInvoicePreviewCore({id:f.db.invoices[0].id,updatedAt:instant,items:[{title:"PRIVATE"}]});
  const result=f.pdfs.at(-1).layout.sections;
  assert.equal(result.length,1);
  assert.match(result[0].bodyHtml,/Tjänst.*Invoice line.*3.*Second line/);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|Åberg|transfer/);
});

test("synced air orders cover connections before ALTEA receives segments, with no fallback after cancellation",async()=>{
  const f=fixture(),d=withTables("C01",["flights","hotels"]);
  attachOrder(f);
  await f.run("PUBLISH",await f.approve(d));
  const {reservationEdition}=core("bookingDocuments","reservationEdition",f);
  const booking={id:"own",booking_reference:"ALTEA",currency:"USD",total:95,payload:{duffelOrder:f.cart.payload.airOrder}};
  const context={segments:[],components:[{booking_id:"own",component_type:"HOTEL",quantity:1,
    payload:{roomCount:3,accommodation:{name:"Residence"}}}]};
  const result=await reservationEdition(booking,"BOOKING_CONFIRMATION",true,context);
  assert.match(result.layout.sections[0].bodyHtml,/SK100.*SK200.*SK300/);
  assert.match(result.layout.sections[1].bodyHtml,/Residence.*<td>3<\/td>/);
  context.segments.push({booking_id:"own",segment_type:"AIR",status:"HX"});
  context.components[0].payload.cancelledAt=instant;
  assert.deepEqual((await reservationEdition(booking,"BOOKING_CONFIRMATION",true,context)).layout.sections,[]);
  f.cart.payload.airOrder.cancelledAt=instant;
  f.cart.payload.stayBooking.status="CANCELLED";
  for(const owned of [true,false]){
    const rows=await f.loadBookingRows(d,f.restRequest,{cart:f.cart,owned});
    assert.deepEqual(rows,{flights:[],hotels:[]});
  }
});

test("HTML confirmations, invoices and reservation sheets have a single letterhead around their content",()=>{
  const artwork=core("documentArtwork","travelsMark,groupMemberMark,letterheadBrands",{});
  const helpers={...core("documentLetterhead","htmlLetterhead",artwork),...core("documentEditions","editionHtml",{})};
  const {renderInvoice}=core("invoice","renderInvoice",helpers);
  const {renderBookingConfirmation}=core("bookingConfirmation","renderBookingConfirmation",helpers);
  const {manifestHtml,controlledFallbackHtml}=core("reservations","manifestHtml,controlledFallbackHtml",helpers);
  const booking={booking_reference:"TEST",status:"CONFIRMED"};
  const edition={code:"C01",version:"1.0",fields:[],layout:{title:"Test document",language:"en",
    letterhead:{issuer:"Issuer <sample>",office:"Office",contact:"test@example.test"},sections:[]}};
  const invoice=renderInvoice({edition:{...edition,code:"C02"},booking});
  const bookingHtml=renderBookingConfirmation({edition,booking,preview:true});
  for(const html of [invoice,bookingHtml,manifestHtml("TEST",booking,[],[],"M1"),controlledFallbackHtml("TEST",booking)]){
    assert.equal(html.match(/class="sk-band"/g)?.length,1);
    assert.match(html,/<div class="sk-band" aria-hidden="true"><\/div>/);
    assert.match(html,/\.sk-band\{height:31pt;background:#022e64/);
    assert.match(html,/class="sk-mast".*data:image\/png;base64,/);
    assert.match(html,/class="sk-end".*SKANDI Group Member/);
  }
  for(const html of [invoice,bookingHtml]){
    assert.match(html,/Issuer &lt;sample&gt;<\/b>Office<br>test@example.test/);
    assert.doesNotMatch(html,/Issuer <sample>/);
  }
  assert.equal(invoice.match(/id="brand_logo"/g)?.length,1);
  assert.match(bookingHtml,/DRAFT PREVIEW/);
});

const clause=()=>({category:"Cancellation terms",language:"en",copies:{
  en:{title:"Cancellation",bodyHtml:"<p>Contact SKANDI Travels. Bring your booking reference.</p>"},
  sv:{title:"Avbokning",bodyHtml:"<p>Kontakta SKANDI Travels. Ta med bokningsnumret.</p>"}
}});
test("DC-05 approves versioned content separately, finds affected copies and never rewrites an issued version",async()=>{
  const f=governed(),item=(await f.run("SHARED_APPROVE",{},clause())).item;
  f.db.legal_policies=[];
  assert.equal(item.revision,1);
  assert.equal((await f.run("LIST")).rows.length,0);
  const list=await f.run("SHARED_LIST");
  assert.deepEqual(list.items[0].languages,["en","sv"]);
  assert.equal(list.items[0].copies,undefined);
  const d=multilingual();
  d.sections=[{...item.copies.en,shared:{id:item.id,revision:1,author:"fake"}}];
  d.translations.sv.sections=[item.copies.sv];
  const saved=await f.approve(d);
  const link={id:item.id,revision:1};
  const fake=structuredClone(d);
  fake.sections[0].shared.revision=42;
  await assert.rejects(f.save(fake,saved),/CREATOR_SHARED_CHANGED/);
  assert.deepEqual(saved.design.sections[0].shared,link);
  const live=(await f.run("PUBLISH",saved)).row;
  const before=structuredClone(f.db.document_definitions[0]);
  assert.doesNotMatch(JSON.stringify(before),/sharedIds|sharedVersions|"shared":/);
  const next=(await f.run("REVISE",live)).row;
  assert.deepEqual(next.design.sections[0].shared,link);
  const root={};
  f.policyContentLinks(root,[{sectionId:"A",...link}],["A"]);
  f.db.legal_policies=[{policy_id:"pol1",document_id:"POL",scope:"internal",title:"Training",sections:[{editions:root}]}];
  const change=clause();
  change.copies.en.bodyHtml="<p>Contact SKANDI Travels. Bring the printed confirmation.</p>";
  const newer=(await f.run("SHARED_APPROVE",item,change)).item;
  assert.equal(newer.revision,2);
  assert.deepEqual(before,f.db.document_definitions[0]);
  assert.deepEqual((await f.run("OPEN",next)).row.design.sections[0],next.design.sections[0]);
  const usage=await f.run("SHARED_USAGE",newer);
  assert.equal(usage.documents.length,3);
  assert.ok(usage.documents.every(doc=>doc.revision===1));
  assert.ok(usage.documents.some(doc=>doc.id==="pol1"));
  await assert.rejects(f.run("SHARED_APPROVE",item,change),/DOCUMENT_CHANGED_RELOAD/);
  Object.assign(next.design.sections[0],newer.copies.en,{shared:{id:item.id,revision:2}});
  const revised=await f.save(next.design,next);
  assert.equal(revised.translationReview.sv.state,"outdated");
  assert.deepEqual(Object.values(revised.translationReview.sv.sentenceChanges),[{added:[1],removed:1}]);
  assert.deepEqual(before,f.db.document_definitions[0]);
  f.become("QA1234");
  const other=await f.run("SHARED_USAGE",newer);
  assert.equal(other.restricted,2);assert.deepEqual(other.documents.map(doc=>doc.id),["pol1"]);
  assert.doesNotMatch(JSON.stringify(other),/C01|Bokningsbekräftelse/);
  assert.equal((await f.run("SHARED_GET",item)).item.canEdit,false);
  await assert.rejects(f.run("SHARED_APPROVE",newer,change),/CREATOR_ACCESS/);
  await assert.rejects(f.run("SHARED_GET",saved),/CREATOR_SHARED_UNAVAILABLE/);
});

test("DC-05 enforces access, explicit approval, portable rich text and protected names",async()=>{
  const f=governed(),bad=clause();
  bad.copies.sv.bodyHtml="<p>Kontakta oss.</p>";
  await assert.rejects(f.run("SHARED_APPROVE",{},bad),/DOCUMENT_PROTECTED_TERMS/);
  await assert.rejects(f.run("SHARED_APPROVE",{},{...clause(),confirmed:false}),/CREATOR_ACCESS/);
  const invalid=clause();
  invalid.copies.en.bodyHtml='<p><a href="#ref-foreign">Here</a></p>';
  await assert.rejects(f.run("SHARED_APPROVE",{},invalid),/CREATOR_SHARED_INVALID/);
  const d=multilingual();
  d.sections[0].body="Use DocuNet for details.";
  await assert.rejects(f.approve(d),/DOCUMENT_PROTECTED_TERMS/);
  d.translations.sv.sections[0].body="Använd DocuNet.";
  assert.equal((await f.approve(d)).translationReview.sv.state,"approved");
  f.session.apps=[];f.session.permissionKeys=["policies"];
  await assert.rejects(f.run("SHARED_APPROVE",{},clause()),/CREATOR_ACCESS/);
  f.session.permissionPreset="read-only";
  await assert.rejects(f.run("SHARED_LIST"),/POLICY_CONTROL_ACCESS_REQUIRED/);
});

test("DocuNet shortcuts require the exact published document, revision, checksum and page boundaries",async()=>{
  const checksum="a".repeat(64),doc={id:"doc",page_count:5},rev={id:"rev",checksum_sha256:checksum};
  let idx={pages:{en:1,sv:3},checksum};
  const {creatorPages}=core("docuNet","creatorPages",{restRequest:async({query})=>{
    assert.equal(query.status,"eq.PUBLISHED");
    assert.equal(query["payload->receipt->>revisionId"],"eq.rev");
    assert.equal(query["payload->receipt->>documentId"],"eq.doc");
    assert.equal(query.select,"idx:payload->receipt->editionIndex");
    return [{idx}];
  }});
  assert.deepEqual(await creatorPages(doc,rev),{editionPages:idx.pages});
  for(const invalid of [{pages:{en:1,sv:6},checksum},{pages:{en:1,sv:1},checksum},{pages:{en:1,sv:3},checksum:"b".repeat(64)}]){
    idx=invalid;assert.deepEqual(await creatorPages(doc,rev),{});
  }
});

test("DC-06 comments resolve stable section IDs on the locked copy and reminders stay inside the assigned review",async()=>{
  const f=governed(),saved=await f.save(bookingTemplate());
  const pending=await f.submit(saved),section=saved.design.sections[0];
  const {row:dated}=await f.run("DEADLINE",pending,{due:"2099-04-10"});
  assert.equal(dated.flow.due,"2099-04-10");
  await assert.rejects(f.run("DEADLINE",dated,{due:"2020-01-01"}),/RELEASE_DATE/);
  const {row:reminded}=await f.run("REMIND",dated);
  assert.equal(reminded.flow.remindedOn,new Date().toISOString().slice(0,10));
  await assert.rejects(f.run("REMIND",reminded),/ALREADY_REMINDED/);
  f.become("OT1234");
  assert.deepEqual((await f.run("LIST")).inbox,[]);
  f.become("QA1234");
  const inbox=(await f.run("LIST")).inbox;
  assert.equal(inbox[0].remindedOn,reminded.flow.remindedOn);
  assert.equal(inbox[0].due,dated.flow.due);
  await assert.rejects(f.run("REMIND",reminded,{assigned:true}),/CREATOR_ACCESS/);
  await assert.rejects(f.run("COMMENT",reminded,{assigned:true,sectionId:randomUUID(),comment:"Test"}),/REVIEW_SECTION/);
  const comment={assigned:true,sectionId:section.reviewId,title:"Untrusted heading",comment:"Check this wording"};
  const item=(await f.run("COMMENT",reminded,comment)).row;
  assert.deepEqual(item.flow.events.at(-1).section,{sectionId:section.reviewId,number:"1",title:section.title});
  await f.run("RETURN",item,comment);
  f.become("TE1234");
  const returned=(await f.run("OPEN",item)).row;
  assert.equal(returned.flow.events.at(-1).section.sectionId,section.reviewId);
  const resubmitted=await f.submit(returned);
  assert.equal(resubmitted.flow.remindedOn,"");
  f.become("QA1234");
  await f.run("APPROVE",resubmitted,{assigned:true});
  f.become("TE1234");
  await f.run("PUBLISH",(await f.run("OPEN",item)).row);
  assert.doesNotMatch(JSON.stringify(f.db.document_definitions),/Check this wording|remindedOn|QA1234/);
});
test("DC-06 restoration forks only a verified ancestor, preserves live controls and requires a new review",async()=>{
  const f=governed(),source=bookingTemplate();
  source.title="Original booking";source.approval=false;
  const {row:first}=await f.run("PUBLISH",await f.save(source));
  const {row:revision}=await f.run("REVISE",first);
  revision.design.title="Current booking";revision.design.approval=true;
  const live=(await f.run("PUBLISH",await f.save(revision.design,revision))).row;
  const before=structuredClone(f.db.document_definitions[0]);
  const input={comment:"Reinstate the approved wording",versionId:first.id,design:{title:"Injected"}};
  await assert.rejects(f.run("RESTORE",live,{...input,versionId:randomUUID()}),/CREATOR_ACCESS/);
  await assert.rejects(f.run("RESTORE",live,{...input,comment:" "}),/REVIEW_NOTE/);
  await assert.rejects(f.run("RESTORE",live,{...input,confirmed:false}),/REVIEW_STATE/);
  const {row:draft}=await f.run("RESTORE",live,input);
  assert.equal(draft.design.title,"Original booking");
  assert.equal(draft.design.approval,true);
  assert.equal(draft.status,"DRAFT");
  assert.equal(draft.flow.events[0].fromVersion,first.receipt.version);
  assert.equal(draft.flow.required,true);
  assert.equal(draft.parentId,live.id);
  await assert.rejects(f.run("PUBLISH",draft),/APPROVAL_REQUIRED/);
  assert.deepEqual(f.db.document_definitions[0],before);
  const approved=await f.accept(draft);
  const {row:released}=await f.run("PUBLISH",approved);
  const {history}=await f.run("HISTORY",released);
  assert.deepEqual(history.map(v=>v.status),["PUBLISHED","SUPERSEDED","SUPERSEDED"]);
  assert.deepEqual(history.map(v=>v.version),["1.3","1.2","1.1"]);
  await assert.rejects(f.run("RESTORE",live,input),/DOCUMENT_CHANGED_RELOAD/);
});

test("shared content usage includes open policy revisions and excludes archived copies",async()=>{
  const f=governed(),item=(await f.run("SHARED_APPROVE",{},clause())).item;
  f.db.legal_policies=[];
  const id=randomUUID();
  const draft={id,member_id:"TE1234",title:"Conditions",entity_id:"BC01",status:"DRAFT",active:false,
    payload:{source:"SKANDI_POLICY_REVISION_V1",card:{scope:"external",status:"Draft",review_state:"CHANGES"},
      sharedIds:[item.id],sharedVersions:{[item.id]:1}}};
  f.db.document_templates.push(draft);
  const {documents}=await f.run("SHARED_USAGE",item);
  assert.equal(documents[0].id,"DCR-"+id);
  assert.equal(documents[0].kind,"POLICY");
  draft.payload.card.review_state="ARCHIVED";
  assert.equal((await f.run("SHARED_USAGE",item)).documents.length,0);
});

test("distribution reads the exact DocuNet revision without recording a view or granting reader access",async()=>{
  const {db,send,inspect,create,session,failures}=await connectedCreator();
  const draft=await create(),preview=await inspect(draft);
  assert.equal(preview.state,"ready",JSON.stringify(preview.checks));
  assert.equal(failures.uploads,0);
  const staged=await send("STAGE",draft);
  assert.equal((await inspect(staged)).state,"staged");
  const live=await send("PUBLISH",staged);
  const before=structuredClone(db);
  const denied=await inspect(live);
  assert.ok(denied.destinations.every(x=>x.status==="restricted"&&!x.href));
  session.profile.departmentId="OPS";
  const report=await inspect(live);
  assert.equal(report.version,"1.0");
  assert.ok(report.publishedAt);
  assert.equal(report.destinations[0].href,"https://example.test/staff/reader?documentId="+live.receipt.documentId);
  assert.equal(report.destinations[1].href,"https://example.test/staff/launchpad");
  assert.doesNotMatch(JSON.stringify(report),/requestId|storage_path|checksum|signedUrl|fingerprint|base64|revisionId/);
  assert.deepEqual(db,before);
  assert.equal(failures.uploads,1);
  session.pageAccess={managed:["/staff/launchpad"],allowed:[]};
  const limited=await inspect(live);
  assert.equal(limited.destinations[1].status,"restricted");
  assert.equal(limited.destinations[1].href,undefined);
  assert.ok(limited.destinations[0].href);
  db.document_definitions.at(-1).active=false;
  assert.equal((await inspect(live)).checks.find(c=>c.label==="PDF").ok,false);
  assert.ok((await inspect(live)).destinations.every(x=>x.status==="attention"&&!x.href));
  session.apps=[];
  await assert.rejects(inspect(live),/CREATOR_ACCESS/);
});

test("DC-07 checks exact definition versions and connected readers without issuing or sending anything",async()=>{
  const f=fixture();
  assert.equal((await f.run("LIST")).distribution,true);
  const samples=[
    ["C01","CONFIRMATION",["ALTEA Reservations","My Trips"]],
    ["C02","INVOICE",["ALTEA Reservations","My Trips","Finance Control"]],
    ["OPS01","REPORT",["Operations"]],["STAFF-AGR","AGREEMENT",["HR / Employee File"]]
  ];
  for(const [code,kind,expected] of samples){
    const d=design(code,kind,[code.startsWith("C")?field("reference",{source:"reference",required:true}):field("details")]);
    const draft=await f.save(d);
    const inspect=async row=>(await f.run("DISTRIBUTION",row,{design:{kind:"MANUAL"},href:"https://bad.example"})).report;
    const preview=await inspect(draft);
    assert.equal(preview.state,"ready",JSON.stringify(preview.checks));
    assert.ok(preview.destinations.every(x=>!x.href));
    const live=(await f.run("PUBLISH",draft)).row;
    await assert.rejects(inspect(draft),/DOCUMENT_CHANGED_RELOAD/);
    const before=structuredClone(f.db);
    for(let i=0;i<2;i++){
      const report=await inspect(live);
      assert.equal(report.state,"available",JSON.stringify(report.checks));
      assert.ok(report.publishedAt);
      assert.deepEqual(report.destinations.map(x=>x.name),["Document Control",...expected]);
      const [first,...rest]=report.destinations;
      assert.equal(first.href,"https://example.test/staff/definitions?templateCode="+code+"&templateVersion="+live.receipt.version);
      assert.ok(rest.every(x=>x.status==="conditional"&&x.href));
      const result=await f.getDocumentControlRecordCore({code,templateVersion:live.receipt.version});
      assert.equal(result.definition.code,code);
      if(kind==="REPORT")assert.equal(result.definition.collection,"reports");
      if(kind==="AGREEMENT")assert.equal(result.definition.collection,"agreements");
    }
    assert.deepEqual(f.db,before);
    const def=f.db.document_definitions.find(item=>item.code===code);
    def.template_version="8.9";
    await assert.rejects(f.getDocumentControlRecordCore({code,templateVersion:live.receipt.version}),/DOCUMENT_CHANGED_RELOAD/);
    const stale=await inspect(live);
    assert.ok(stale.destinations.every(x=>!x.href&&x.status==="attention"));
  }
  assert.equal(f.db.document_instances.length+f.db.document_delivery_log.length,0);
});

test("distribution verifies references against the intended audience and excludes private language work",async()=>{
  let calls=0;
  const f=fixture({listPolicyDocumentsCore:async()=>({policies:[
    {scope:"internal",active:true,status:"Published",slug:"staff",route:"/staff/policy?slug=staff"}
  ]}),getDocuNetViewerBootstrapCore:async()=>{calls++;return {documents:[]};}});
  const d=design("C01","CONFIRMATION",[field("reference",{source:"reference",required:true})]);
  const inspect=async row=>(await f.run("DISTRIBUTION",row)).report;
  d.sections[0].bodyHtml='<a href="https://example.test/staff/policy?slug=staff">Staff only</a>';
  const draft=await f.save(d);
  assert.equal((await inspect(draft)).checks.find(c=>c.label==="References").ok,false);
  assert.equal(calls,0);
  d.sections[0].bodyHtml='<a href="https://elsewhere.test/info">Information</a>';
  d.translations={sv:{title:"Test",sections:[{title:"Syfte",body:"Villkor"}],labels:{form_reference:"Referens"}}};
  const pending=await f.save(d,draft);
  const unapproved=await inspect(pending);
  assert.equal(unapproved.checks.find(c=>c.label==="Languages").ok,false);
  d.translations.sv.hold=true;
  const held=await f.save(d,pending),report=await inspect(held);
  assert.equal(report.ready,true,JSON.stringify(report.checks));
  assert.match(report.checks.find(c=>c.label==="Languages").detail,/Held back SV/);
  assert.equal(f.pdfs.at(-1).layout.language,"en");
  assert.doesNotMatch(JSON.stringify(report),/Villkor/);
  f.session.profile.skId="AB4321";
  await assert.rejects(inspect(held),/CREATOR_ACCESS/);
});
