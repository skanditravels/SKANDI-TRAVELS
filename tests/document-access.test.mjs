import {createHash,randomUUID} from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const require = createRequire(new URL("../scripts/package.json", import.meta.url));
const {JSDOM} = require("jsdom");
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const core = "src/backend/SKANDI_CORE/";
function load(path, bindings, names = []) {
  const code = read(path).replace(/^import\s+[^;]+;\n/gm, "").replace(/^export /gm, "");
  return new Function(...Object.keys(bindings), code + "\nreturn {" + names.join(",") + "};")(...Object.values(bindings));
}
const cartId = "11111111-1111-4111-8111-111111111111";
const documentId = "22222222-2222-4222-8222-222222222222";
const otherId = "33333333-3333-4333-8333-333333333333";
const stamp = "2026-12-01T01:00:00.000Z";
const input = { bookingId: "CART-123", documentId, expectedVersion: 2, expectedUpdatedAt: stamp };
const issued = {status:"ISSUED", issued_at:stamp, issued_payload:{fields:{name:"Issued copy",secret:"internal"}}};
const values = {name:"Tove", kids:0, assistance:false};
const calls = ["downloadControlledDocumentCore","listMyBookingDocumentsCore", "acknowledgeCustomerDocumentCore", "ownedCustomerDocument",
  "customerDocumentSummary", "canAcknowledgeDocument", "assertDocumentRevision", "updateCurrentDocument", "issueControlledDocumentCore",
  "getDocumentControlBootstrapCore", "listDocumentControlDataCore", "createControlledDocumentCore",
  "getDocumentControlRecordCore","saveDocumentDefinitionCore","changeControlledDocumentCore"];
const formCalls = ["getDocumentFillerPayloadCore","saveDocumentFillerDraftCore","submitDocumentFillerCore","acknowledgeDocumentFillerCore","signDocumentFillerCore","downloadDocumentFillerCore"];

function fixture() {
  const state = {
    member: {_id:"member-A",loginEmail:"guest@example.test",loginEmailVerified:true},
    session: {allowedApps:["document-control"],profile:{skId:"AB1234",station:"ARN"}},
    cart: {id:cartId, cart_id:input.bookingId, member_id:"member-A", email:"guest@example.test"},
    doc: {station_code:"ARN",id:documentId, document_number:"TEST-123", document_code:"C01", booking_id:cartId,
      version:2, updated_at:stamp, status:"DRAFT", requires_signature:false, requires_approval:false,
      issued_at:null, sent_at:null, acknowledged_at:null, superseded_by_document_id:null, traveler_id:otherId,
      source_event_ids:[otherId], live_payload:{internal:"hidden",fields:{price:75,secret:"hidden"}}},
    definition:{id:otherId,updated_at:stamp,code:"C01",name:"Booking form",category:"Bookings",active:true,settings:{internal:true},
      customer_instance_access:"SECURE_MEMBER_OR_ACCESS_CODE",template_version:"1",
      field_schema:{required:["name","kids","assistance"],properties:{
        name:{customerEditable:true,type:"string",maxLength:12},
        kids:{customerEditable:true,type:"integer",minimum:0,maximum:5},
        assistance:{customerEditable:true,type:"boolean"},
        day:{customerEditable:true,type:"date"}, choice:{customerEditable:true,enum:["A","B"]},
        secret:{internal:true,customerEditable:true}, price:{customerEditable:true},
        locked:{readOnly:true,customerEditable:true}, staff:{type:"string"}
      }}},
    mappings:[{field_name:"price",source_path:"private.internal.price",required:true}],
    writes:[],reads:[],versions:[],document_approvals:[],document_signatures:[],document_delivery_log:[]
  };
  async function restRequest({table,method = "GET",query,body,prefer}) {
    if (["document_approvals","document_signatures","document_delivery_log"].includes(table)) {
      if (method==="POST") {
        const row={id:randomUUID(),...structuredClone(body)};
        state[table].push(row);
        return [structuredClone(row)];
      }
      const rows=state[table].filter(row=>Object.entries(query).every(([k,v])=>
        ["order","select","limit"].includes(k)||v===(row[k]==null?"is.null":"eq."+row[k])));
      if (method==="PATCH") for (const row of rows) Object.assign(row,body);
      return structuredClone(rows);
    }
    if (table==="document_versions") {
      if (method==="POST") {
        assert.equal(prefer,"resolution=ignore-duplicates,return=representation");
        assert.equal(query.on_conflict,"document_id,version");
        if(state.failArchive) throw new Error("ARCHIVE_UNAVAILABLE");
        if(state.versions.some(v=>v.version===body.version)) return [];
        state.versions.push(structuredClone(body));
        return [structuredClone(body)];
      }
      if(query.version.startsWith("eq.")) return state.versions.filter(v=>"eq."+v.version===query.version);
      return [...state.versions].reverse();
    }
    if (method==="POST" && table==="document_instances") {
      state.doc={id:documentId,...structuredClone(body)};
      return [structuredClone(state.doc)];
    }
    if (method==="PATCH" && table==="document_definitions") {
      if(state.changeTemplate) state.definition.updated_at="changed";
      for (const [key,value] of Object.entries(query)) {
        if(value!=="eq."+state.definition[key]) return [];
      }
      Object.assign(state.definition,structuredClone(body));
      return [structuredClone(state.definition)];
    }
    if (method === "PATCH") {
      assert.equal(table,"document_instances");
      state.writes.push({query,body});
      if (state.change) Object.assign(state.doc,state.change);
      for (const [key,filter] of Object.entries(query)) {
        const val=state.doc[key];
        if (filter !== (val == null ? "is.null" : "eq." + val)) return [];
      }
      Object.assign(state.doc,body);
      return [structuredClone(state.doc)];
    }
    state.reads.push({table,query});
    if (table === "booking_carts") {
      if(query.id) return state.collision ? [{id:otherId}] : [];
      return [state.cart];
    }
    // Deliberately return more columns than requested to test output filtering.
    if (table === "document_instances") return [structuredClone(state.doc)];
    if (table === "document_definitions") return state.definition ? [state.definition] : [];
    if (["document_events","document_rules","compliance_records"].includes(table)) return [];
    if (table === "document_field_mappings") return state.mappings;
    throw new Error("Unexpected table " + table);
  }
  const forms = load(core+"documentForms.js",{restRequest,SkandiError:Error},
    ["activeMappings","validateValue","managedForm","formFields","buildForm","editableDefinition","staffAnswers","pinDefinition"]);
  const execution=load(core+"documentExecution.js",{restRequest,createHash},[
    "executionSettings","prepareExecution","mayDecide","signRevision","signatureOffer","decideRevision",
    "reopenRevision","executionSummary","verifyExecution","prepareDelivery","confirmDelivery"
  ]);
  const control = load(core+"documentControl.js",{...execution,...forms,
    renderDocumentPdf:async data=>{state.staffCopy=data;return {fileName:"sample.pdf",base64:"Ynl0ZXM="};},getCurrentCustomerMemberCore:async()=>state.member,
    requireStaffPortalSessionCore:async()=>state.session,restRequest},calls);
  const filler = load(core+"documentFiller.js",{...control,...forms,...execution,restRequest,SkandiError:Error,
    renderDocumentPdf:async data=>{
      state.rendered=data;
      return {fileName:"test.pdf",base64:"Ynl0ZXM=",sha256:createHash("sha256").update("bytes").digest("hex")};
    }},formCalls);
  return Object.assign(state,control,filler);
}

test("the document web methods stay member-only and internal helpers stay server-side",()=>{
  for (const file of ["documentControl", "documentFiller"]) {
    const web=read(core+file+".web.js");
    assert.equal((web.match(/webMethod\(Permissions.SiteMember/g)||[]).length,file==="documentControl"?12:6);
    assert.doesNotMatch(web,/ownedCustomerDocument|updateCurrentDocument|Permissions.Anyone/);
    for (const name of web.match(/\b\w+Core\b/g)) assert.match(read(core+file+".js"),new RegExp("export async function "+name+"\\("));
  }
});

test("the customer list recognizes both saved keys and emits only summary fields",async()=>{
  for (const [bookingId,linked] of [[cartId,input.bookingId],[input.bookingId,cartId]]) {
    const f=fixture();
    f.doc.booking_id=linked;
    const {documents}=await f.listMyBookingDocumentsCore({bookingId});
    assert.equal(documents.length,1);
    assert.equal(documents[0].definition_name,"Booking form");
    assert.equal(documents[0].version,2);
    assert.doesNotMatch(JSON.stringify(documents),/payload|hidden|source_event|traveler|booking_id|settings/);
    const read=f.reads.find(x=>x.table==="document_instances").query;
    assert.equal(read.booking_id,"in.("+cartId+",CART-123)");
    // Only the pinned title scalar may be read from either private payload.
    assert.doesNotMatch(read.select.replace(",issued_name:issued_payload->>definitionName,assigned_name:live_payload->>definitionName",""),/\*|payload/);
  }
});

test("a member id wins over email and unassigned carts require a verified login address",async()=>{
  const f=fixture();
  f.cart.member_id="member-B";
  await assert.rejects(f.listMyBookingDocumentsCore(input),/BOOKING_ACCESS_DENIED/);
  f.cart.member_id=null;
  f.member.loginEmailVerified=false;
  await assert.rejects(f.getDocumentFillerPayloadCore(input),/BOOKING_ACCESS_DENIED/);
  f.member.loginEmailVerified=true;
  assert.equal((await f.listMyBookingDocumentsCore(input)).documents.length,1);
  f.collision=true;
  await assert.rejects(f.listMyBookingDocumentsCore(input),/BOOKING_ACCESS_DENIED/);
  f.member=null;
  await assert.rejects(f.listMyBookingDocumentsCore(input),/CUSTOMER_SIGN_IN_REQUIRED/);
  assert.equal(f.writes.length,0);
});

test("read, save, submit and both acknowledgement paths reject an unrelated document",async()=>{
  const f=fixture();
  f.doc.booking_id=otherId;
  assert.deepEqual((await f.listMyBookingDocumentsCore(input)).documents,[]);
  for (const action of [...formCalls,"acknowledgeCustomerDocumentCore"]) {
    await assert.rejects(f[action]({...input,fields:values}),/DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE/);
  }
  assert.equal(f.writes.length,0);
  assert.ok(f.reads.filter(r=>r.table==="document_instances").every(r=>r.query.booking_id));
});

test("inactive, unknown, staff-only, cancelled and superseded records are excluded",async()=>{
  for(const change of [f=>f.definition.active=false,f=>f.definition=null,
    f=>f.definition.customer_instance_access="NONE",f=>f.definition.customer_instance_access="UNKNOWN",
    f=>f.doc.superseded_by_document_id=otherId,f=>f.doc.status="CANCELLED",f=>f.doc.status="EXPIRED"]) {
    const f=fixture();Object.assign(f.doc,issued);change(f);
    assert.deepEqual((await f.listMyBookingDocumentsCore(input)).documents,[]);
    await assert.rejects(f.acknowledgeCustomerDocumentCore(input),/NOT_ACCESSIBLE/);
    assert.equal(f.writes.length,0);
  }
});

test("acknowledgement needs an issued snapshot and matches the exact displayed revision once",async()=>{
  const f=fixture();
  await assert.rejects(f.acknowledgeCustomerDocumentCore(input),/NOT_ACKNOWLEDGEABLE/);
  Object.assign(f.doc,issued,{status:"SENT",sent_at:stamp});
  const view=await f.getDocumentFillerPayloadCore(input);
  assert.equal(view.instance.issued_payload.fields.name,"Issued copy");
  // Legacy snapshots have no frozen schema to prove the original audience for a new PDF.
  assert.equal(view.canDownload,false);
  await assert.rejects(f.downloadDocumentFillerCore({...revisionOf(f),action:"PREPARE"}),/NOT_ISSUED/);
  assert.ok(!view.instance.live_payload && !view.editable && view.canAcknowledge);
  await assert.rejects(f.acknowledgeCustomerDocumentCore({...input,expectedVersion:1}),/CHANGED_RELOAD/);
  const result=await f.acknowledgeDocumentFillerCore(input);
  assert.equal(result.version,2);assert.equal(result.acknowledgedAt,f.doc.acknowledged_at);
  assert.equal(f.doc.status,"ACKNOWLEDGED");
  await assert.rejects(f.acknowledgeCustomerDocumentCore(input),/NOT_ACKNOWLEDGEABLE/);
  assert.equal(f.writes.length,1);
  assert.equal(f.writes[0].query.booking_id,"eq."+cartId);
  assert.equal(f.writes[0].query.acknowledged_at,"is.null");
});

test("a concurrent change cannot produce a successful acknowledgement, edit, submission or issue",async()=>{
  for(const [action,initial,change] of [
    ["acknowledgeCustomerDocumentCore",issued,{booking_id:otherId}],
    ["acknowledgeDocumentFillerCore",issued,{superseded_by_document_id:otherId}],
    ["submitDocumentFillerCore",{},{status:"READY"}],
    ["saveDocumentFillerDraftCore",{},{updated_at:"2026-12-02T00:00:00Z"}],
    ["issueControlledDocumentCore",{status:"READY"},{version:3}],
    ["issueControlledDocumentCore",{status:"READY"},{requires_approval:true}]
  ]) {
    const f=fixture();
    Object.assign(f.doc,initial);f.change=change;
    await assert.rejects(f[action]({...input,fields:values}),/CHANGED_RELOAD/);
    assert.equal(f.writes.length,1);
    assert.equal(f.writes[0].query.version,"eq.2");
    assert.equal(f.writes[0].query.updated_at,"eq."+stamp);
  }
});

test("unconfigured forms block all field updates and mappings never grant edit access",async()=>{
  const f=fixture();
  f.definition.field_schema={};
  const result=await f.getDocumentFillerPayloadCore(input);
  assert.equal(result.editable,false);
  assert.deepEqual(result.instance.live_payload.fields,{});
  assert.deepEqual(result.fieldMappings,[]);
  await assert.rejects(f.submitDocumentFillerCore({...input,fields:{}}),/NO_EDITABLE_FIELDS/);
  await assert.rejects(f.saveDocumentFillerDraftCore({...input,fields:{price:5}}),/NO_EDITABLE_FIELDS/);
  assert.equal(f.writes.length,0);
});

test("unknown, internal, mapped, unsafe and non-scalar inputs are rejected on both writes",async()=>{
  const f=fixture();
  for(const fields of [[],null,{unknown:true},{price:0},{locked:"a"},{staff:"a"},{secret:"a"},
      {constructor:"a"},JSON.parse('{"__proto__":true}'),{name:{a:1}},{name:"x".repeat(13)},
      {assistance:"false"},{kids:1.5},{kids:6},{choice:"C"},{day:"2026-02-29"}]){
    for (const action of ["saveDocumentFillerDraftCore","submitDocumentFillerCore"]) {
      await assert.rejects(f[action]({...input,fields}),/FIELD_(NOT_EDITABLE|VALUE_INVALID)/);
    }
  }
  assert.equal(f.writes.length,0);
});

test("draft and submission keep system values on the server and require the last saved revision",async()=>{
  const f=fixture();
  let view=await f.getDocumentFillerPayloadCore(input);
  assert.equal(view.editable,true);
  assert.doesNotMatch(JSON.stringify(view),/settings|private.internal|secret|hidden|source_path/);
  const draft=await f.saveDocumentFillerDraftCore({...input,fields:{name:"Tove"}});
  assert.deepEqual(draft.instance.live_payload.fields,{name:"Tove"});
  assert.equal(f.doc.live_payload.fields.price,75);
  await assert.rejects(f.submitDocumentFillerCore({...input,fields:values}),/CHANGED_RELOAD/);
  const next={...input,expectedUpdatedAt:draft.instance.updated_at,expectedVersion:draft.instance.version};
  await assert.rejects(f.submitDocumentFillerCore({...next,fields:{name:"  "}}),/REQUIRED_FIELDS_MISSING/);
  const submitted=await f.submitDocumentFillerCore({...next,fields:{kids:0,assistance:false}});
  assert.equal(submitted.instance.status,"READY");
  assert.deepEqual(submitted.instance.live_payload.fields,values);
  assert.equal(f.doc.live_payload.internal,"hidden");
  assert.equal(f.doc.live_payload.fields.price,75);
  await assert.rejects(f.saveDocumentFillerDraftCore({...input,fields:values}),/NOT_EDITABLE/);
  assert.equal(f.writes.length,2);
});

test("array definitions accept only explicit grants and enforce required fields",async()=>{
  const f=fixture();
  f.definition.field_schema=[{id:"title",customerEditable:true,required:true},{name:"internal"}];
  await assert.rejects(f.submitDocumentFillerCore({...input,fields:{}}),/REQUIRED_FIELDS_MISSING/);
  await assert.rejects(f.saveDocumentFillerDraftCore({...input,fields:{internal:1}}),/FIELD_NOT_EDITABLE/);
  const result=await f.submitDocumentFillerCore({...input,fields:{title:"Tove"}});
  assert.deepEqual(result.instance.live_payload.fields,{title:"Tove"});
});

test("issuance uses the staff session and cannot bypass pending signatures or approvals",async()=>{
  const f=fixture();
  f.session={allowedApps:["transport-compliance"]};
  await assert.rejects(f.getDocumentControlBootstrapCore(),/ACCESS_REQUIRED/);
  assert.equal(f.reads.length,0);
  f.session={allowedApps:["document-control"],profile:{skId:"AB1234",station:"ARN"}};
  Object.assign(f.doc,{status:"READY",requires_signature:true});
  await assert.rejects(f.issueControlledDocumentCore(input),/SIGNATURE_REQUIRED/);
  Object.assign(f.doc,{requires_signature:false,requires_approval:true});
  await assert.rejects(f.issueControlledDocumentCore(input),/APPROVAL_REQUIRED/);
  f.doc.requires_approval=false;
  const result=await f.issueControlledDocumentCore({...input,issuedBy:"other"});
  assert.equal(result.issuedBy,"AB1234");
  assert.equal(result.document.status,"ISSUED");
  assert.deepEqual(f.doc.issued_payload,f.doc.live_payload);
  assert.equal(result.document.version,3);
  assert.ok(!result.document.issued_payload);
  assert.equal(f.writes.length,1);
});

test("Wix preserves the viewer and filler messages, binding actions to the displayed document",async()=>{
  let handler, ready;
  const sent=[], writes=[];
  const html={postMessage:m=>sent.push(m),onMessage:fn=>{handler=fn;}};
  const $w=selector=>{assert.equal(selector,"#documentViewerHtml");return html;};
  $w.onReady=fn=>{ready=fn;};
  load("src/pages/Document Filler.hz1s8.js",{
    $w, wixWindowFrontend:{lightbox:{getContext:()=>null}},wixLocationFrontend:{query:{bookingId:input.bookingId,documentId}},
    getDocumentFillerPayload:async()=>({instance:{id:documentId,version:2,updated_at:stamp}}),
    acknowledgeDocumentFiller:async data=>{writes.push(data);return {ok:true};}
  });
  ready();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(sent.map(x=>x.type),["DOCUMENT_FILLER_LOAD","DOCUMENT_VIEWER_LOAD"]);
  const send=(payload={},source="SKANDI_DOCUMENT_VIEWER")=>handler({data:{source,type:"DOCUMENT_VIEWER_ACKNOWLEDGE",payload}});
  await send({documentId:otherId});
  assert.equal(sent.at(-1).payload.code,"DOCUMENT_CHANGED_RELOAD");
  await send({expectedVersion:1});
  await send({},"OTHER");
  assert.equal(writes.length,0);
  await send();
  assert.deepEqual(writes,[input]);
  assert.ok(sent.some(x=>x.type==="DOCUMENT_FILLER_ACKNOWLEDGE_RESULT"));
});

test("registered Document Center renders document names and error messages as plain text",()=>{
  const path="skandi-embeds/customer-document-center/skandi-customer-document-center";
  const {window}=new JSDOM(read(path+".html"),{runScripts:"outside-only"});
  const posts=[];
  window.postMessage=data=>posts.push(data);
  window.eval(read(path+".js"));
  const send=(type,payload)=>window.dispatchEvent(new window.MessageEvent("message",{
    source:window.parent,data:{source:"SKANDI_WIX_PARENT",type,payload}
  }));
  const caption="<strong>April</strong>";
  send("CUSTOMER_DOCUMENTS_LOAD",{bookingId:cartId,documents:[{id:documentId,definition_name:caption,status:"REQUIRED"}]});
  const root=window.document.getElementById("documents");
  assert.equal(root.querySelector("h3").textContent,caption);
  assert.equal(root.querySelector("strong"),null);
  root.querySelector("[data-action]").click();
  assert.equal(posts.at(-1).type,"CUSTOMER_DOCUMENT_COMPLETE");
  assert.equal(posts.at(-1).payload.documentId,documentId);
  send("CUSTOMER_DOCUMENTS_ERROR",{message:caption});
  assert.equal(root.textContent,caption);
  assert.equal(root.querySelector("strong"),null);
  window.close();
});

test("stale forms, missing edit stamps and unresolved sign-off flags cannot advance the workflow",async()=>{
  const f=fixture();
  await assert.rejects(f.submitDocumentFillerCore({...input,fields:values,expectedTemplateVersion:"0"}),/CHANGED_RELOAD/);
  await assert.rejects(f.saveDocumentFillerDraftCore({...input,expectedUpdatedAt:null,fields:values}),/CHANGED_RELOAD/);
  Object.assign(f.doc,issued,{requires_signature:true});
  assert.equal((await f.getDocumentFillerPayloadCore(input)).canAcknowledge,false);
  await assert.rejects(f.acknowledgeCustomerDocumentCore(input),/NOT_ACKNOWLEDGEABLE/);
  assert.equal(f.writes.length,0);
});

const staffField={key:"form_count",type:"integer",label:"Bags",required:true,audience:"staff"};
const memberField={key:"form_seat",type:"choice",label:"Preference",required:true,audience:"customer",options:["Window","Aisle"]};
const revisionOf=f=>({...input,expectedUpdatedAt:f.doc.updated_at,expectedVersion:f.doc.version});
const configure=(f,fields=[staffField])=>f.saveDocumentDefinitionCore({code:f.definition.code,fields,reason:"Add field",
  expectedTemplateVersion:f.definition.template_version,expectedUpdatedAt:f.definition.updated_at});
function emptyForm(){
  const f=fixture();
  f.session.permissionKeys=["documents.manage"];
  Object.assign(f.definition,{field_schema:{},template_version:"1.0"});
  f.mappings=[];
  return f;
}
test("station scope is enforced for register, detail, transitions and issuance before reading answers",async()=>{
  const f=fixture();
  const data=await f.getDocumentControlBootstrapCore();
  assert.equal(data.agent,"AB1234");
  assert.equal(data.canConfigure,false);
  assert.equal(data.instances.length,1);
  assert.doesNotMatch(JSON.stringify(data),/settings|source_path|secret|live_payload|field_schema/);
  assert.ok(f.reads.every(r=>!r.query.select.includes("*")));
  assert.equal(f.reads.find(r=>r.table==="document_events").query.station_code,"eq.ARN");
  assert.equal(f.reads.find(r=>r.table==="compliance_records").query["metadata->>station"],"eq.ARN");
  await assert.rejects(configure(f),/ACCESS_REQUIRED/);
  Object.assign(f.doc,{station_code:"JFK",status:"READY"});
  assert.deepEqual((await f.listDocumentControlDataCore({tab:"instances",station:"JFK"})).rows,[]);
  for (const name of ["getDocumentControlRecordCore","changeControlledDocumentCore","issueControlledDocumentCore"]) {
    await assert.rejects(f[name]({...input,station:"JFK",action:"RETURN",reason:"Check"}),/DOCUMENT_NOT_FOUND/);
  }
  assert.ok(f.reads.filter(r=>r.table==="document_instances").every(r=>r.query.station_code==="eq.ARN"));
  f.session.profile.station="";
  await assert.rejects(f.getDocumentControlBootstrapCore(),/STATION_REQUIRED/);
  assert.equal(f.writes.length,0);
});
test("definition editor rejects collisions, incompatible grants, DocuNet templates and concurrent updates",async()=>{
  const f=emptyForm();
  for(const fields of [[],[staffField,staffField],[{...staffField,key:"constructor"}],[{...staffField,type:"html"}],
    [{...memberField,options:["A","a"]}],[{...staffField,type:"string",maxLength:6000}]]){
    await assert.rejects(configure(f,fields),/CONFIGURATION_INVALID/);
  }
  f.mappings=[{field_name:staffField.key}];
  await assert.rejects(configure(f),/CONFIGURATION_INVALID/);
  f.mappings=[];
  f.definition.customer_instance_access="NONE";
  await assert.rejects(configure(f,[memberField]),/CONFIGURATION_INVALID/);
  f.definition.generation_mode="CONTROLLED_PDF";
  await assert.rejects(configure(f),/FORM_LOCKED/);
  f.definition.generation_mode="MANUAL";
  f.changeTemplate=true;
  await assert.rejects(configure(f),/CHANGED_RELOAD/);
  assert.equal(f.definition.template_version,"1.0");
  assert.equal(f.definition.settings.formRevisions,undefined);
});
test("form versions apply to new drafts only and never grant access to legacy answers",async()=>{
  const f=emptyForm();
  f.doc.live_payload.fields.form_seat="Window";
  const saved=await configure(f,[staffField,memberField]);
  assert.equal(saved.definition.template_version,"1.1");
  assert.equal(saved.definition.booking_required,true);
  assert.equal(f.definition.settings.internal,true);
  assert.equal((await f.getDocumentFillerPayloadCore(input)).editable,false);
  await assert.rejects(f.createControlledDocumentCore({code:"C01"}),/BOOKING_REQUIRED/);
  await assert.rejects(f.createControlledDocumentCore({code:"C01",bookingId:"OTHER"}),/BOOKING_REQUIRED/);
  await f.createControlledDocumentCore({code:"C01",bookingId:cartId,station:"JFK"});
  assert.equal(f.doc.station_code,"ARN");
  await configure(f,[staffField]);
  const view=await f.getDocumentControlRecordCore({code:"C01"});
  assert.deepEqual(view.history.map(r=>r.version),["1.1","1.0"]);
  assert.deepEqual(view.history[0].fields.map(field=>field.key),["form_count","form_seat"]);
  assert.doesNotMatch(JSON.stringify(view),/settings|private.internal|source_path/);
  const member=await f.getDocumentFillerPayloadCore(input);
  assert.equal(member.definition.template_version,"1.1");
  assert.deepEqual(Object.keys(member.definition.field_schema.properties),["form_seat"]);
  assert.doesNotMatch(JSON.stringify(member),/form_count|formRevisions|AB1234/);
});
test("customer submission, staff review, issue and acknowledgement keep one immutable revision sequence",async()=>{
  const f=emptyForm();
  await configure(f,[memberField,staffField]);
  await f.createControlledDocumentCore({code:"C01",bookingId:cartId});
  const act=(action,fields,reason)=>f.changeControlledDocumentCore({...revisionOf(f),action,fields,reason});
  await assert.rejects(act("REVIEW"),/TRANSITION_DENIED/);
  await assert.rejects(act("SAVE",{form_seat:"Window"}),/NOT_EDITABLE/);
  await assert.rejects(f.submitDocumentFillerCore({...revisionOf(f),fields:{form_count:0}}),/NOT_EDITABLE/);
  await assert.rejects(f.submitDocumentFillerCore({...revisionOf(f),fields:{form_seat:"Invalid"}}),/VALUE_INVALID/);
  const submitted=await f.submitDocumentFillerCore({...revisionOf(f),fields:{form_seat:"Window"}});
  assert.equal(submitted.instance.status,"UNDER_REVIEW");
  await assert.rejects(act("READY"),/REQUIRED_FIELDS_MISSING/);
  await act("READY",{form_count:0});
  const ready=revisionOf(f);
  await assert.rejects(act("ISSUE"),/TRANSITION_DENIED/);
  await f.issueControlledDocumentCore(ready);
  const issuedCopy=structuredClone(f.doc.issued_payload);
  assert.equal(issuedCopy.fields.form_count,0);
  assert.equal(issuedCopy.fields.form_seat,"Window");
  await assert.rejects(f.issueControlledDocumentCore(ready),/CHANGED_RELOAD/);
  const ack=await f.acknowledgeCustomerDocumentCore(revisionOf(f));
  assert.equal(ack.version,4);
  assert.equal(ack.currentVersion,5);
  await assert.rejects(act("REVOKE"),/REASON_REQUIRED/);
  await act("REVOKE",{},"Withdrawn");
  assert.deepEqual((await f.listMyBookingDocumentsCore(input)).documents,[]);
  await act("ARCHIVE",{},"Closed");
  assert.deepEqual(f.doc.issued_payload,issuedCopy);
  assert.equal(f.doc.version,7);
  assert.deepEqual(f.versions.map(v=>v.payload.status),["DRAFT","UNDER_REVIEW","READY","ISSUED","ACKNOWLEDGED","REVOKED"]);
  assert.equal(f.versions[1].payload.live_payload.fields.form_count,undefined);
  const view=await f.getDocumentControlRecordCore(input);
  assert.deepEqual(view.history.map(v=>v.version),[7,6,5,4,3,2,1]);
  assert.deepEqual(view.actions,[]);
  assert.doesNotMatch(JSON.stringify(view),/live_payload|issued_payload|settings/);
});
test("staff review requires source fields, preserves false and zero and never clears approval or signature gates",async()=>{
  const f=emptyForm();
  f.definition.settings.requires_approval=true;
  f.definition.settings.requires_signature=true;
  f.mappings=[{field_name:"imported",required:true}];
  await configure(f,[staffField,{key:"form_paid",type:"boolean",label:"Paid",required:true,audience:"staff"}]);
  await f.createControlledDocumentCore({code:"C01"});
  const act=(action,fields={},reason="Reviewed")=>f.changeControlledDocumentCore({...revisionOf(f),action,fields,reason});
  await act("SAVE",{form_count:0,form_paid:false});
  await assert.rejects(act("READY"),/TRANSITION_DENIED/);
  await assert.rejects(act("REVIEW",{imported:true}),/NOT_EDITABLE/);
  await assert.rejects(act("REVIEW"),/REQUIRED_FIELDS_MISSING/);
  f.doc.live_payload.fields.imported="Value from source";
  await act("REVIEW");
  await act("READY");
  await assert.rejects(f.issueControlledDocumentCore(revisionOf(f)),/SIGNATURE_REQUIRED/);
  assert.deepEqual((await f.getDocumentControlRecordCore(input)).actions,["RETURN","CANCEL"]);
  await act("RETURN");
  await act("CANCEL");
  assert.equal(f.doc.requires_approval,true);
  assert.equal(f.doc.requires_signature,true);
  assert.equal(f.doc.status,"CANCELLED");
});
test("failed archive blocks a mutation, and retries reuse only an identical captured version",async()=>{
  const f=fixture();
  const save=()=>f.saveDocumentFillerDraftCore({...input,fields:{name:"Tove"}});
  f.failArchive=true;
  await assert.rejects(save(),/ARCHIVE_UNAVAILABLE/);
  assert.equal(f.writes.length,0);
  f.failArchive=false;
  f.change={station_code:"JFK"};
  await assert.rejects(save(),/CHANGED_RELOAD/);
  assert.equal(f.versions.length,1);
  assert.equal(f.doc.version,2);
  delete f.change;
  await assert.rejects(save(),/VERSION_CONFLICT/);
  f.doc.station_code="ARN";
  const view=await f.getDocumentControlRecordCore(input);
  assert.deepEqual(view.history.map(v=>v.version),[2]);
  await save();
  assert.equal(f.versions.length,1);
  assert.equal(f.doc.version,3);
  assert.equal(f.versions[0].payload.live_payload.fields.name,undefined);
});

function pageBridge(path,embed,bindings) {
  let handler;
  const replies=[];
  const $w=id=>{
    assert.equal(id,embed);
    return {onMessage:fn=>{handler=fn;},postMessage:m=>replies.push(m)};
  };
  $w.onReady=fn=>fn();
  load("src/pages/"+path,{$w,...bindings});
  const send=(source,type,payload={},requestId=1)=>handler({data:{source,type,payload,requestId}});
  return {send,replies};
}
test("standalone center links only the returned owned IDs, retains lightbox and fails closed on refresh",async()=>{
  const source="SKANDI_CUSTOMER_DOCUMENT_CENTER";
  for (const popup of [false,true]) {
    const f=fixture(),nav=[],closed=[];
    const {send,replies}=pageBridge("Customer Document Center.jtp4b.js","#customerDocumentCenterHtml",{
      APP_ROUTES:{customerDocumentCenter:"/center",documentFiller:"/fill",myTrips:"/trips"},
      wixLocationFrontend:{query:{bookingId:input.bookingId},to:path=>nav.push(path)},
      wixWindowFrontend:{lightbox:{getContext:()=>popup?{cartId:cartId}:null,close:v=>closed.push(v)}},
      listMyBookingDocuments:f.listMyBookingDocumentsCore
    });
    await send(source,"CUSTOMER_DOCUMENT_CENTER_READY");
    assert.equal(replies[0].type,"CUSTOMER_DOCUMENTS_LOAD");
    await send(source,"CUSTOMER_DOCUMENT_OPEN",{documentId:otherId});
    assert.equal(nav.length+closed.length,0);
    await send(source,"CUSTOMER_DOCUMENT_COMPLETE",{documentId,bookingId:"ignored"});
    if (popup) assert.deepEqual(closed,[{action:"COMPLETE_DOCUMENT",documentId,bookingId:cartId}]);
    else assert.deepEqual(nav,["/fill?bookingId=CART-123&documentId="+documentId]);
    f.cart.member_id="other";
    await send(source,"CUSTOMER_DOCUMENT_REFRESH");
    assert.equal(replies.at(-1).type,"CUSTOMER_DOCUMENTS_ERROR");
    await send(source,"CUSTOMER_DOCUMENT_OPEN",{documentId});
    assert.equal(nav.length+closed.length,1);
  }
});
test("staff page guards its message source, carries the issue revision and sanitizes backend errors",async()=>{
  const f=fixture(),source="SKANDI_DOCUMENT_CONTROL";
  f.doc.status="READY";
  const {send,replies}=pageBridge("Staff Document Control.ycgof.js","#documentControlHtml",{
    issueControlledDocument:f.issueControlledDocumentCore,getDocumentControlRecord:f.getDocumentControlRecordCore,
    changeControlledDocument:async()=>{throw new Error("private operator details");}
  });
  await send("UNKNOWN","DOCUMENT_CONTROL_ISSUE",input);
  assert.equal(replies.length,0);
  await send(source,"DOCUMENT_CONTROL_VIEW",input,7);
  assert.equal(replies[0].requestId,7);
  assert.equal(replies[0].payload.actions.includes("ISSUE"),true);
  await send(source,"DOCUMENT_CONTROL_ISSUE",{documentId});
  assert.equal(replies.at(-1).type,"DOCUMENT_CONTROL_ERROR");
  assert.equal(f.writes.length,0);
  await send(source,"DOCUMENT_CONTROL_ISSUE",input);
  assert.equal(replies.at(-1).payload.document.status,"ISSUED");
  await send(source,"DOCUMENT_CONTROL_CHANGE",input);
  assert.doesNotMatch(JSON.stringify(replies.at(-1)),/private operator details/);
});
test("customer editor and Wix bridge round trip a draft, typed submission and receipt on the same pinned form",async t=>{
  const f=emptyForm();
  const numeric={...staffField,audience:"customer"};
  const checkbox={...memberField,key:"form_confirm",label:"<em>Confirm</em>",type:"boolean"};
  await configure(f,[numeric,memberField,checkbox]);
  await f.createControlledDocumentCore({code:"C01",bookingId:cartId});
  const path="skandi-embeds/document-filler/skandi-document-filler";
  const {window}=new JSDOM(read(path+".html"),{url:"https://widget.example",runScripts:"outside-only"});
  t.after(()=>window.close());
  const doc=window.document,nav=[],posts=[];
  const $w=id=>{
    assert.equal(id,"#documentViewerHtml");
    return {
      onMessage:fn=>{window.postMessage=m=>{posts.push(m);fn({data:m});};},
      postMessage:data=>window.dispatchEvent(new window.MessageEvent("message",{source:window.parent,data}))
    };
  };
  $w.onReady=fn=>fn();
  load("src/pages/Document Filler.hz1s8.js",{$w,APP_ROUTES:{customerDocumentCenter:"/center"},
    wixLocationFrontend:{query:input,to:path=>nav.push(path)},wixWindowFrontend:{lightbox:{getContext:()=>null}},
    getDocumentFillerPayload:f.getDocumentFillerPayloadCore,saveDocumentFillerDraft:f.saveDocumentFillerDraftCore,
    submitDocumentFiller:f.submitDocumentFillerCore,acknowledgeDocumentFiller:f.acknowledgeDocumentFillerCore});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  window.eval(read(path+".js"));
  await tick();
  assert.equal(doc.querySelector("#bookingAnswers em"),null);
  doc.querySelector("input").value="0";
  doc.querySelectorAll("select")[0].value="1";
  doc.querySelectorAll("select")[1].value="1";
  doc.querySelector("#saveAnswers").click();
  await tick();
  assert.deepEqual(f.doc.live_payload.fields,{form_count:0,form_seat:"Aisle",form_confirm:false});
  assert.equal(f.doc.version,2);
  doc.querySelector("#submitAnswers").click();
  await tick();
  assert.equal(f.doc.status,"UNDER_REVIEW");
  assert.equal(posts.at(-1).payload.expectedVersion,2);
  assert.equal(doc.querySelector("#bookingAnswers input"),null);
  await f.changeControlledDocumentCore({...revisionOf(f),action:"READY"});
  await f.issueControlledDocumentCore(revisionOf(f));
  doc.querySelector("#formsRetry").click();
  await tick();
  assert.equal(doc.querySelector("#ackReceipt").hidden,false);
  doc.querySelector("#ackReceipt").click();
  await tick();
  assert.equal(f.doc.status,"ACKNOWLEDGED");
  assert.equal(doc.querySelector("#ackReceipt").hidden,true);
  doc.querySelector("#formsBack").click();
  assert.deepEqual(nav,["/center?bookingId=CART-123"]);
});

async function pendingExecution({signature=true,approval=true}={}) {
  const f=emptyForm();
  await f.saveDocumentDefinitionCore({code:"C01",fields:[memberField,staffField],reason:"Review settings",
    expectedTemplateVersion:"1.0",expectedUpdatedAt:stamp,requirements:{signature,approval}});
  await f.createControlledDocumentCore({code:"C01",bookingId:cartId});
  f.act=(action,fields={},reason="Reviewed answers")=>f.changeControlledDocumentCore({...revisionOf(f),action,fields,reason});
  await f.submitDocumentFillerCore({...revisionOf(f),fields:{form_seat:"Aisle"}});
  await f.act("READY",{form_count:123456});
  const offer=(await f.getDocumentFillerPayloadCore(input)).signature;
  f.signInput={...revisionOf(f),digest:offer?.digest,name:"Test Member",consent:true,signerId:"ignored"};
  return f;
}

test("approval and signature evidence is specific to a revision, member, content and independent staff actor",async()=>{
  const f=await pendingExecution();
  assert.equal(f.doc.status,"WAITING_FOR_SIGNATURE");
  await assert.rejects(f.act("APPROVE"),/TRANSITION_DENIED/);
  await assert.rejects(f.signDocumentFillerCore({...f.signInput,consent:false}),/CONSENT_REQUIRED/);
  await assert.rejects(f.signDocumentFillerCore({...f.signInput,digest:"wrong"}),/CHANGED_RELOAD/);
  f.member._id="another";
  await assert.rejects(f.signDocumentFillerCore(f.signInput),/BOOKING_ACCESS_DENIED/);
  f.member._id="member-A";
  await f.signDocumentFillerCore(f.signInput);
  await assert.rejects(f.signDocumentFillerCore(f.signInput),/CHANGED_RELOAD/);
  assert.equal(f.document_signatures.length,1);
  assert.equal(f.document_signatures[0].signer_id,"member-A");
  assert.equal(f.doc.status,"WAITING_FOR_APPROVAL");
  await assert.rejects(f.act("APPROVE"),/TRANSITION_DENIED/);
  f.session.profile.skId="CD5678";
  f.session.permissionKeys=[];
  await assert.rejects(f.act("APPROVE"),/TRANSITION_DENIED/);
  f.session.permissionKeys=["documents.manage"];
  await assert.rejects(f.act("APPROVE",{},""),/REASON_REQUIRED/);
  await f.act("APPROVE");
  assert.equal(f.document_approvals[0].approver_id,"CD5678");
  assert.equal(f.doc.status,"READY");
  f.doc.live_payload.fields.form_count=7;
  await assert.rejects(f.issueControlledDocumentCore(revisionOf(f)),/EVIDENCE_INVALID/);
  f.doc.live_payload.fields.form_count=123456;
  const approval=f.document_approvals.pop();
  await assert.rejects(f.issueControlledDocumentCore(revisionOf(f)),/EVIDENCE_INVALID/);
  f.document_approvals.push(approval);
  await f.issueControlledDocumentCore(revisionOf(f));
  assert.equal(f.doc.status,"ISSUED");
  const view=await f.getDocumentFillerPayloadCore(input);
  assert.equal(view.canDownload,true);
  assert.doesNotMatch(JSON.stringify(view),/123456|CD5678|member-A|signature_data|approver_id/);
});
test("rejection restores gates and old consent cannot sign corrected answers",async()=>{
  const f=await pendingExecution();
  await f.signDocumentFillerCore(f.signInput);
  f.session.profile.skId="CD5678";
  await f.act("REJECT");
  assert.equal(f.document_approvals[0].decision,"REJECTED");
  assert.equal(f.doc.status,"DRAFT");
  assert.equal(f.doc.requires_signature,true);assert.equal(f.doc.requires_approval,true);
  assert.equal(f.doc.live_payload.execution,undefined);
  await f.submitDocumentFillerCore({...revisionOf(f),fields:{form_seat:"Window"}});
  await f.act("READY");
  await assert.rejects(f.signDocumentFillerCore({...f.signInput,...revisionOf(f)}),/CHANGED_RELOAD/);
  assert.ok(f.versions.some(v=>v.payload.live_payload.execution?.signed));
});
test("a losing signature attempt cannot release a revision or be reused",async()=>{
  const f=await pendingExecution({approval:false});
  f.change={updated_at:"2026-12-02T10:00:00Z"};
  await assert.rejects(f.signDocumentFillerCore(f.signInput),/CHANGED_RELOAD/);
  assert.equal(f.doc.live_payload.execution.signed,undefined);
  assert.equal(f.doc.requires_signature,true);
  await assert.rejects(f.issueControlledDocumentCore(revisionOf(f)),/SIGNATURE_REQUIRED/);
});
test("delivery requires an issued customer projection and a matching browser hash",async()=>{
  const f=await pendingExecution({signature:false});
  const download=(action="PREPARE",extra={})=>f.downloadDocumentFillerCore({...revisionOf(f),action,...extra});
  await assert.rejects(download(),/NOT_ISSUED/);
  f.session.profile.skId="CD5678";await f.act("APPROVE");await f.issueControlledDocumentCore(revisionOf(f));
  const pdf=await download();
  assert.deepEqual(f.rendered.sections,[{label:"Preference",text:"Aisle"}]);
  const row=f.document_delivery_log[0];
  assert.equal(row.delivery_status,"PREPARED");assert.equal(row.delivered_at,null);
  const proof={deliveryId:pdf.deliveryId,sha256:createHash("sha256").update("bytes").digest("hex")};
  await assert.rejects(download("RECEIVED",{...proof,sha256:"0".repeat(64)}),/EVIDENCE_INVALID/);
  f.member._id="wrong";await assert.rejects(download("RECEIVED",proof),/BOOKING_ACCESS_DENIED/);
  f.member._id="member-A";await download("RECEIVED",proof);
  assert.equal(row.delivery_status,"BROWSER_RECEIVED");assert.ok(row.delivered_at);
  await assert.rejects(download("RECEIVED",proof),/EVIDENCE_INVALID/);
  const view=await f.getDocumentControlRecordCore(input);
  assert.equal(view.execution.delivery[0].status,"BROWSER_RECEIVED");
  assert.ok(!f.doc.sent_at && !f.doc.acknowledged_at);
  await f.act("REVOKE");
  await assert.rejects(download(),/NOT_ACCESSIBLE/);
});

test("staff PDF uses the frozen staff copy and repeats station and lifecycle checks",async()=>{
  const f=await pendingExecution({signature:true,approval:false});
  await assert.rejects(f.downloadControlledDocumentCore(revisionOf(f)),/NOT_ISSUED/);
  await f.signDocumentFillerCore(f.signInput);
  await f.issueControlledDocumentCore(revisionOf(f));
  f.doc.live_payload.fields.form_count=999;
  const file=await f.downloadControlledDocumentCore(revisionOf(f));
  assert.equal(file.fileName,"internal-sample.pdf");
  assert.equal(f.staffCopy.sections[1].text,"123456");
  assert.match(f.staffCopy.sections[2].text,/Test Member/);
  f.session.profile.station="XXX";f.session.permissionKeys=[];
  await assert.rejects(f.downloadControlledDocumentCore(revisionOf(f)),/DOCUMENT_NOT_FOUND/);
});

// Connect the two real embeds to their page controllers and the existing
// in-memory document services. A denied reload must also clear the old DOM.
async function customerPage(t,f,key,query={}) {
  const {APP_ROUTES}=await import("../src/public/siteMap.js");
  const center=key==="customer-document-center";
  const stem="skandi-embeds/"+key+"/skandi-"+key,nav=[];
  const {window}=new JSDOM(read(stem+".html"),{url:"https://widget.example",runScripts:"outside-only"});
  t.after(()=>window.close());
  const $w=id=>{
    assert.equal(id,center?"#customerDocumentCenterHtml":"#documentViewerHtml");
    return {
      onMessage:fn=>{window.postMessage=data=>fn({data});},
      postMessage:data=>window.dispatchEvent(new window.MessageEvent("message",{source:window.parent,data}))
    };
  };
  $w.onReady=fn=>fn();
  load("src/pages/"+(center?"Customer Document Center.jtp4b.js":"Document Filler.hz1s8.js"),{
    $w,APP_ROUTES,wixLocationFrontend:{query,to:path=>nav.push(path)},wixWindowFrontend:{lightbox:{getContext:()=>null}},
    listMyBookingDocuments:f.listMyBookingDocumentsCore,getDocumentFillerPayload:f.getDocumentFillerPayloadCore
  });
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  window.eval(read(stem+".js"));
  await tick();
  return {doc:window.document,tick,nav,APP_ROUTES};
}

test("direct document links offer a valid route back with no internal parameter names",async t=>{
  const f=fixture();
  const center=await customerPage(t,f,"customer-document-center");
  assert(center.doc.querySelector("#refreshBtn").hidden);
  center.doc.querySelector("#closeBtn").click();
  assert.deepEqual(center.nav,[center.APP_ROUTES.myTrips]);
  for(const query of [{},{bookingId:input.bookingId}]){
    const {doc,nav,APP_ROUTES}=await customerPage(t,f,"document-filler",query);
    assert(doc.querySelector("#bookingForm").hidden);
    assert(doc.querySelector("#formsRetry").hidden);
    assert.doesNotMatch(doc.body.textContent,/bookingId|documentId/);
    assert.match(doc.querySelector("#formsBack").textContent,query.bookingId?/Travel documents/:/My trips/);
    doc.querySelector("#formsBack").click();
    assert.deepEqual(nav,[query.bookingId?APP_ROUTES.customerDocumentCenter+"?bookingId="+query.bookingId:APP_ROUTES.myTrips]);
  }
  assert.equal(f.writes.length,0);
});

test("a member can follow the center link and a change of member clears both views on refresh",async t=>{
  const f=fixture();
  f.doc.live_payload.fields.name="Tove";
  const center=await customerPage(t,f,"customer-document-center",{bookingId:input.bookingId});
  center.doc.querySelector("[data-open]").click();
  const link=new URL(center.nav[0],"https://widget.example");
  assert.equal(link.pathname,center.APP_ROUTES.documentFiller);
  assert.equal(link.searchParams.get("documentId"),documentId);
  const {doc,tick}=await customerPage(t,f,"document-filler",Object.fromEntries(link.searchParams));
  assert.equal(doc.querySelector("#bookingAnswers input").value,"Tove");
  assert.match(doc.querySelector("#formNumber").textContent,/TEST-123/);
  f.member._id="member-B";
  center.doc.querySelector("#refreshBtn").click();
  doc.querySelector("#formsRetry").click();
  await tick();
  assert.equal(center.doc.querySelector("[data-open]"),null);
  assert.doesNotMatch(center.doc.body.textContent,/TEST-123/);
  assert(doc.querySelector("#bookingForm").hidden);
  assert.equal(doc.querySelector("#bookingAnswers").childElementCount,0);
  assert.equal(doc.querySelector("#formNumber").textContent,"");
  assert.match(doc.querySelector("#formMessage").textContent,/unavailable/);
  assert.equal(f.writes.length,0);
});
