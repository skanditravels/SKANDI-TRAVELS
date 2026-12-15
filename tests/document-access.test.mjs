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
const calls = ["listMyBookingDocumentsCore", "acknowledgeCustomerDocumentCore", "ownedCustomerDocument",
  "customerDocumentSummary", "canAcknowledgeDocument", "assertDocumentRevision", "updateCurrentDocument", "issueControlledDocumentCore",
  "getDocumentControlBootstrapCore"];
const formCalls = ["getDocumentFillerPayloadCore","saveDocumentFillerDraftCore","submitDocumentFillerCore","acknowledgeDocumentFillerCore"];

function fixture() {
  const state = {
    member: {_id:"member-A",loginEmail:"guest@example.test",loginEmailVerified:true},
    session: {allowedApps:["document-control"],profile:{skId:"AB1234"}},
    cart: {id:cartId, cart_id:input.bookingId, member_id:"member-A", email:"guest@example.test"},
    doc: {id:documentId, document_number:"TEST-123", document_code:"C01", booking_id:cartId,
      version:2, updated_at:stamp, status:"DRAFT", requires_signature:false, requires_approval:false,
      issued_at:null, sent_at:null, acknowledged_at:null, superseded_by_document_id:null, traveler_id:otherId,
      source_event_ids:[otherId], live_payload:{internal:"hidden",fields:{price:75,secret:"hidden"}}},
    definition:{code:"C01",name:"Booking form",category:"Bookings",active:true,settings:{internal:true},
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
    writes:[],reads:[]
  };
  async function restRequest({table,method = "GET",query,body}) {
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
    if (table === "document_field_mappings") return state.mappings;
    throw new Error("Unexpected table " + table);
  }
  const control = load(core+"documentControl.js",{getCurrentCustomerMemberCore:async()=>state.member,
    requireStaffPortalSessionCore:async()=>state.session,restRequest},calls);
  const filler = load(core+"documentFiller.js",{...control,restRequest,SkandiError:Error},formCalls);
  return Object.assign(state,control,filler);
}

test("the document web methods stay member-only and internal helpers stay server-side",()=>{
  for (const file of ["documentControl", "documentFiller"]) {
    const web=read(core+file+".web.js");
    assert.equal((web.match(/webMethod\(Permissions.SiteMember/g)||[]).length,file==="documentControl"?8:4);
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
    assert.doesNotMatch(read.select,/\*|payload/);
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
  const next={...input,expectedUpdatedAt:draft.instance.updated_at};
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
  f.session={allowedApps:["document-control"],profile:{skId:"AB1234"}};
  Object.assign(f.doc,{status:"READY",requires_signature:true});
  await assert.rejects(f.issueControlledDocumentCore(input),/SIGNATURE_REQUIRED/);
  Object.assign(f.doc,{requires_signature:false,requires_approval:true});
  await assert.rejects(f.issueControlledDocumentCore(input),/APPROVAL_REQUIRED/);
  f.doc.requires_approval=false;
  const result=await f.issueControlledDocumentCore({...input,issuedBy:"other"});
  assert.equal(result.issuedBy,"AB1234");
  assert.equal(result.document.status,"ISSUED");
  assert.deepEqual(result.document.issued_payload,f.doc.live_payload);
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

test("retained Document Center renders document names and error messages as plain text",()=>{
  const path="skandi-embeds/_unregistered/jtp4b/jtp4b";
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
