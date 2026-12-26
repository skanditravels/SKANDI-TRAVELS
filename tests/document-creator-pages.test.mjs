import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const {JSDOM}=createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sheet="skandi-embeds/document-filler/skandi-form-sheet.js";
function page(t,stem){
  const {window:w}=new JSDOM(read(stem+".html"),{runScripts:"outside-only",url:"https://example.test/"});
  t.after(()=>w.close());
  w.scrollTo=()=>{};
  w.structuredClone=structuredClone;
  const errors=[],events=[];
  w.addEventListener("error",e=>errors.push(e.message));
  t.after(()=>assert.deepEqual(errors,[]));
  w.postMessage=data=>events.push(data);
  const reply=(type,payload,requestId)=>w.dispatchEvent(new w.MessageEvent("message",{
    source:w.parent,data:{source:"SKANDI_WIX_PARENT",type,payload,requestId}}));
  w.eval(read(sheet));
  return {w,reply,events,doc:w.document,q:sel=>w.document.querySelector(sel),start:()=>w.eval(read(stem+".js"))};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test("a legacy controller timeout leaves Document Creator visible and the policy register usable",async t=>{
  const {w,events,reply,q,start}=page(t,"riaintra-embeds/policy-control/skandi-policy-control");
  const standard=w.setTimeout.bind(w);
  let expire;
  w.setTimeout=(fn,ms,...args)=>{
    if(ms===9000){expire=fn;return 9000;}
    return standard(fn,ms,...args);
  };
  w.eval(read("riaintra-embeds/policy-control/skandi-document-pages.js"));
  w.eval(read("riaintra-embeds/policy-control/skandi-document-creator.js"));
  start();
  assert.equal(events.at(-1).type,"POLICY_READY");
  reply("POLICY_BOOTSTRAP",{ok:true,profile:{skId:"AB1234"},policies:[]});
  assert.equal(q("#creator h1").textContent,"Document Creator");
  assert.equal(events.at(-1).payload.action,"LIST");
  expire();
  await tick();
  assert.equal(q("#creator").hidden,false);
  assert.match(q(".dc-connection").textContent,/Wix controller/);
  assert.equal(q('[data-key="booking"]'),null);
  q('[data-dc="policies"]').click();
  assert.equal(q("#policyApp").hidden,false);
  assert.ok(!q("#creatorBtn").classList.contains("hidden"));
  q("#creatorBtn").click();
  q('[data-dc="refresh"]').click();
  const {requestId}=events.at(-1).payload;
  reply("CREATOR_RESULT",{requestId,result:{ok:true,rows:[],categories:[],caps:{template:true,manual:false}}});
  await tick();
  assert.ok(q('[data-key="minor"]'));
  assert.equal(q('[data-key="manual"]'),null);
  q('[data-key="minor"]').click();
  assert.equal(q(".sf-title").textContent,"Unaccompanied Minor Form");
  q('[data-dc="save"]').click();
  assert.match(q("#dcNotice").textContent,/cannot preserve/);
  assert.equal(events.at(-1).payload.action,"LIST");
  q('[data-dc="copy"]').click();
  assert.doesNotMatch(q("#dcPage").textContent,/Staff review/);
});
test("the member sheet renders the permitted grouping as text and still submits typed values",t=>{
  const {reply,start,q,events}=page(t,"skandi-embeds/document-filler/skandi-document-filler");
  start();
  const properties={form_contact:{label:"Contact name",type:"string",customerEditable:true,required:true},
    form_ok:{label:"Confirmed",type:"boolean",customerEditable:true}};
  const grid={form_contact:{width:8,group:"Contact"},form_ok:{width:4,group:"Contact"}};
  reply("DOCUMENT_FILLER_LOAD",{instance:{id:"x",version:1,updated_at:"now",status:"DRAFT"},
    definition:{name:"Example",field_schema:{properties},layout:{kind:"FORM",booking:true,grid,
      header:{instructions:"<b>Check the details</b>",confidential:true}}},editable:true});
  assert.equal(q(".sf-instructions b"),null);
  assert.equal(q(".sf-instructions").textContent,"<b>Check the details</b>");
  assert.equal(q(".sf-group-title").textContent,"Contact");
  assert.equal(q(".sf-line").children.length,2);
  assert.equal(q(".sf-line").firstElementChild.style.flexGrow,"8");
  q(".sf-cell input").value="Test traveler";
  q(".sf-cell select").value="1";
  q("#saveAnswers").click();
  assert.deepEqual({...events.at(-1).payload.fields},{form_contact:"Test traveler",form_ok:false});
  reply("DOCUMENT_FILLER_ERROR",{code:"DOCUMENT_NOT_FOUND_OR_NOT_ACCESSIBLE"});
  assert.equal(q(".sf-sheet"),null);
});
test("a staff sheet edits only staff answers and preserves the selected document version",t=>{
  const {reply,start,q,events}=page(t,"riaintra-embeds/document-control/skandi-document-control");
  start();
  reply("DOCUMENT_CONTROL_BOOTSTRAP",{openDocumentId:"row",instances:[],station:"ARN",agent:"TE1234"});
  const grid={form_name:{width:6,group:"Report"},form_notes:{width:6,group:"Report",box:"long"}};
  reply("DOCUMENT_CONTROL_OPEN_VIEWER",{kind:"instance",name:"Incident report",
    document:{id:"row",document_number:"OPS-1",version:3,status:"DRAFT",updated_at:"now",station_code:"ARN"},
    actions:["SAVE"],layout:{kind:"REPORT",grid},history:[],missingMappings:[],
    fields:[{key:"form_name",label:"Name",type:"string",audience:"customer",value:"Visible"},
      {key:"form_notes",label:"Review",type:"string",audience:"staff",maxLength:500}]});
  assert.equal(q(".sf-sheet [data-answer=form_name]"),null);
  assert.equal(q(".sf-sheet .pair strong").textContent,"Visible");
  q(".sf-sheet textarea").value="Follow up";
  q("[data-action=SAVE]").click();
  assert.equal(events.at(-1).payload.expectedVersion,3);
  assert.deepEqual({...events.at(-1).payload.fields},{form_notes:"Follow up"});
});

async function workspace(t,extra={}){
  const p=page(t,"riaintra-embeds/policy-control/skandi-policy-control");
  const {w,reply,events,start,q}=p;
  w.confirm=()=>true;
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.eval(read("riaintra-embeds/policy-control/skandi-rich-sections.js"));
  w.eval(read("riaintra-embeds/policy-control/skandi-translation-center.js"));
  w.eval(read("riaintra-embeds/policy-control/skandi-release-review.js"));
  w.eval(read("riaintra-embeds/policy-control/skandi-document-pages.js"));
  w.eval(read("riaintra-embeds/policy-control/skandi-document-creator.js"));
  start();
  const policy={_id:"policy",title:"Uniform policy",documentId:"UC1",owner:"Uniform team",status:"Published",
    scope:"internal",updatedAt:"2025-01-01",reviewDate:"2025-03-01",sections:[]};
  reply("POLICY_BOOTSTRAP",{ok:true,profile:{skId:"AB1234"},editions:true,translationCenter:true,releaseWorkflow:true,revisionManagement:extra.revisionManagement,distribution:extra.distribution,policies:[policy]});
  const complete=async result=>{
    const requestId=events.at(-1).payload.requestId;
    reply("CREATOR_RESULT",{requestId,result:{ok:true,...result}});
    await tick();
  };
  await complete({rows:[{id:"one",kind:"MANUAL",status:"DRAFT",title:"Service manual",owner:"Crew",code:"TRAIN-2"}],
    categories:["Operations"],caps:{manual:true,template:true},editions:true,translationCenter:true,releaseWorkflow:true,manualLetterhead:true,formHeadings:true,
    layoutTools:true,actualPreview:true,richSections:true,bookingSources:{reference:"Booking reference",currency:"Currency",total:"Booking total",
      date:"Booking created",status:"Booking status",hotel:"Hotel name"},...extra});
  const click=action=>q('[data-dc="'+action+'"]').click();
  const input=(sel,text)=>{
    const el=q(sel);el.focus();
    if(el.dataset.live)el.textContent=text;
    else el.value=text;
    el.dispatchEvent(new w.Event("input",{bubbles:true}));
  };
  return {...p,complete,click,input,policy};
}

test("library filters surface a due policy and open that exact record in the existing editor",async t=>{
  const {q,input,doc,policy,events,reply}=await workspace(t);
  assert.equal(doc.querySelectorAll(".dc-record").length,2);
  input("#dcSearch","crew TRAIN");
  assert.equal(q(".dc-record").dataset.id,"one");
  input("#dcSearch","");
  q('[data-key="attention"]').click();
  assert.equal(doc.querySelectorAll(".dc-record").length,1);
  assert.match(q(".dc-record").textContent,/Review due/);
  q(".dc-record").click();
  assert.equal(events.at(-1).type,"POLICY_GET_REQUEST");
  assert.equal(events.at(-1).payload._id,policy._id);
  reply("POLICY_DETAIL",{ok:true,policy,revisions:[]});
  assert.equal(q("#policyApp").hidden,false);
  assert.equal(q("#content #title").value,"Uniform policy");
});

test("canvas editing, undo and a data condition reach the draft. Test values stay out of SAVE",async t=>{
  const {q,events,click,input,doc,complete}=await workspace(t);
  q('[data-key="booking"]').click();
  input('[data-live="title"]',"Sample confirmation");
  assert.equal(q('[data-prop="title"]').value,"Sample confirmation");
  click("undo");assert.equal(q("#dcName").textContent,"Booking Confirmation");
  click("redo");assert.equal(q("#dcName").textContent,"Sample confirmation");
  click("binding");
  q('[data-key="hotel"]').click();
  assert.equal(doc.querySelectorAll("[data-live=label]").length,6);
  input('[data-live="label"][data-pos="5"]',"Your hotel");
  click("insert");
  input('[data-part=sections][data-live=title]',"Arrival");
  input('[data-live=body]',"Check in at reception.");
  input('[data-when=source]',"hotel");
  click("test");
  input('[data-sample=hotel]',"Sample address");
  click("test-pdf");
  const preview=events.at(-1).payload;
  assert.equal(preview.action,"DRAFT_PDF");
  assert.equal(preview.input.sample.hotel,"Sample address");
  await complete({ok:false,error:"CREATOR_UNCONFIRMED"});
  click("save");
  const {action,input:data}=events.at(-1).payload;
  assert.equal(action,"SAVE");
  assert.equal(data.design.sections[0].when.source,"hotel");
  assert.match(data.design.sections[0].bodyHtml,/Check in at reception/);
  assert.equal(data.design.fields.at(-1).source,"hotel");
  assert.equal(data.design.fields.at(-1).label,"Your hotel");
  assert.doesNotMatch(JSON.stringify(data),/Sample address/);
  await complete({row:{id:"new",kind:"CONFIRMATION",status:"DRAFT",updatedAt:"first",design:data.design}});
  click("copy");
  assert.equal(q("[data-live]"),null);
});

test("private autosave uses the current revision and keeps typing during a save after a conflict",async t=>{
  const {q,w,click,input,complete,events}=await workspace(t);
  let fire;
  const timeout=w.setTimeout.bind(w);
  w.setTimeout=(cb,ms,...rest)=>ms===2400?(fire=cb,888):timeout(cb,ms,...rest);
  q('[data-key="agreement"]').click();
  input(".sf-title","Original");
  assert.equal(fire,undefined);
  click("save");
  const first=structuredClone(events.at(-1).payload.input.design);
  const row={id:"saved",status:"DRAFT",updatedAt:"first",kind:"AGREEMENT",design:first};
  await complete({row});
  input(".sf-title","Revision two");
  const saving=fire();
  const next=events.at(-1).payload.input;
  assert.equal(next.updatedAt,"first");
  input(".sf-title","Revision three");
  assert.equal(next.design.title,"Revision two");
  await complete({row:{...row,updatedAt:"second",design:next.design}});
  await saving;
  assert.equal(q("#dcName").textContent,"Revision three");
  const retry=fire();
  assert.equal(events.at(-1).payload.input.updatedAt,"second");
  await complete({ok:false,error:"DOCUMENT_CHANGED_RELOAD"});
  await retry;
  assert.match(q("#dcNotice").textContent,/Autosave paused/);
  assert.equal(q(".sf-title").textContent,"Revision three");
  assert.match(q("#dcState").textContent,/Unsaved/);
});

test("reuse copies page design without taking ownership, workflow, content or identity from the other document",async t=>{
  const {q,click,complete,events}=await workspace(t);
  q('[data-key="incident"]').click();
  click("reuse");click("reuse-open");
  assert.equal(events.at(-1).payload.input.id,"one");
  await complete({row:{id:"one",design:{kind:"MANUAL",style:"letter",brand:"group",owner:"Private owner",
    title:"Unrelated",code:"TRAIN-2",sections:[{title:"Other text",body:"Private text"}],fields:[],
    issuerDetails:{region:"US",issuer:"Example"}}}});
  click("reuse-design");click("save");
  const {design:d}=events.at(-1).payload.input;
  assert.equal(d.kind,"REPORT");assert.equal(d.code,"OPS01");
  assert.equal(d.brand,"group");assert.equal(d.style,"letter");assert.equal(d.issuerDetails.issuer,"Example");
  assert.equal(d.approval,true);
  assert.doesNotMatch(JSON.stringify(d),/Private|TRAIN-2|Unrelated/);
});

test("library searches permitted language editions, filters destinations and opens actionable review",async t=>{
  const sample={id:"x",kind:"MANUAL",title:"Ground operations",code:"OPS77",owner:"Crew",status:"DRAFT",
    updatedAt:"2026-12-01",language:"en",translationStatus:{sv:"review",no:"held"}};
  const {q,input,click,events,complete,doc}=await workspace(t,{rows:[sample]});
  assert.equal(q("#dcStart").open,false);
  click("templates");assert.equal(q("#dcStart").open,true);
  input("#dcFindTemplate","minor");
  assert.equal(doc.querySelectorAll(".dc-card:not([hidden])").length,1);
  click("close-templates");
  input("#dcDestination","DocuNet");input("#dcLanguage","sv");
  assert.equal(doc.querySelectorAll(".dc-record").length,1);
  assert.match(q(".dc-language-list").textContent,/EN SV\* NO \(held\)/);
  input("#dcLanguage","fi");assert.equal(q(".dc-record"),null);
  click("reset-filters");assert.equal(doc.querySelectorAll(".dc-record").length,2);
  q('.dc-record[data-id="x"]').click();
  assert.equal(events.at(-1).payload.action,"OPEN");
  await complete({row:{...sample,design:{...sample,fields:[],sections:[],brand:"travels",translations:{}}}});
  assert.equal(q('.dc-edit nav [aria-pressed=true]').dataset.step,"languages");
});

test("focus hides both side panels without losing draft or selection, and Review reopens the editor",async t=>{
  const {q,click,input,w}=await workspace(t);
  click("templates");q('[data-key="manual"]').click();
  input('[data-prop=title]',"Keep this title");
  const page=q("#dcPage");
  click("toggle-outline");assert.ok(q(".dc-studio.dc-no-outline"));
  click("toggle-editor");assert.ok(q(".dc-studio.dc-no-editor"));
  assert.equal(q("#dcPage"),page);
  q("#creator").dispatchEvent(new w.KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  assert.equal(q(".dc-no-editor,.dc-no-outline"),null);
  click("focus");click("go-review");
  assert.equal(q(".dc-no-editor"),null);
  assert.equal(q('#dcName').textContent,"Keep this title");
  assert.equal(q('.dc-edit nav [aria-pressed=true]').dataset.step,"review");
});

test("verification only checks the saved version and exposes a reader link only to the matched audience",async t=>{
  const {q,click,complete,events}=await workspace(t,{releaseChecks:true});
  q('.dc-record[data-id="one"]').click();
  const design={kind:"MANUAL",language:"en",brand:"travels",title:"Guide",revision:"1.0",
    fields:[],sections:[{title:"Safety",body:"Checklist"}],code:"OPS01A",owner:"Crew",
    category:"Operations",services:["ALL"],audiences:["OPS"],markets:["ALL"]};
  const row={id:"one",kind:design.kind,status:"PUBLISHED",design,updatedAt:"saved",title:design.title,
    receipt:{destination:"DocuNet",version:"1.0"},flow:{events:[]}};
  await complete({row});
  click("check-release");
  const command=events.at(-1).payload;
  assert.equal(command.action,"CHECK_RELEASE");
  assert.deepEqual(Object.keys(command.input).sort(),["id","updatedAt"]);
  const report={state:"PUBLISHED",destination:"DocuNet",version:"1.0",checkedAt:"2026-12-24",languages:["en"],
    pages:7,audienceMatch:false,href:"https://example.test/docunet",services:["ALL"],markets:["ALL"],audiences:["OPS"]};
  await complete({report});
  assert.match(q("#dcCheckResult").textContent,/Outside this audience/);
  assert.equal(q("#dcCheckResult a"),null);
  click("check-release");await complete({report:{...report,audienceMatch:true}});
  assert.equal(q("#dcCheckResult a").href,report.href);
  click("check-release");await complete({ok:false,error:"CREATOR_NOT_AVAILABLE"});
  assert.equal(q("#dcCheckResult a"),null);
  assert.match(q("#dcCheckResult").textContent,/does not match/);
});

test("an interrupted attempt exposes status refresh and an explicit recovery action",async t=>{
  const {q,click,complete,events}=await workspace(t,{releaseChecks:true});
  q('.dc-record[data-id="one"]').click();
  const row={id:"one",status:"PROCESSING",updatedAt:"lock",recovery:"STAGE",design:{
    kind:"MANUAL",language:"en",brand:"travels",title:"Guide",revision:"1.0",code:"OPS42",
    category:"Operations",owner:"Crew",services:["ALL"],markets:["ALL"],audiences:["OPS"],fields:[],
    sections:[{title:"Safety",body:"Check instructions."}]},kind:"MANUAL",title:"Guide",flow:{events:[]}};
  await complete({row});
  assert.equal(q("[data-dc=publish]"),null);
  click("reload-release");assert.equal(events.at(-1).payload.action,"OPEN");
  await complete({row});
  click("recover");
  assert.equal(events.at(-1).payload.action,"RECOVER");
  assert.equal(events.at(-1).payload.input.confirmed,true);
  await complete({row:{...row,updatedAt:"done",status:"STAGED",staged:true}});
  assert.ok(q("[data-dc=publish]"));
});

test("a failed DocuNet check explains the failure and reloads the saved draft before an explicit retry",async t=>{
  const {q,click,complete,events}=await workspace(t);
  q('.dc-record[data-id="one"]').click();
  const design={kind:"MANUAL",language:"en",brand:"travels",title:"Service manual",revision:"1.0",
    fields:[],sections:[{title:"Procedure",body:"Review the checklist."}],code:"TRAIN-2",owner:"Crew",
    category:"Operations",services:["ALL"],audiences:["ALL"],markets:["ALL"]};
  const row={id:"one",kind:design.kind,status:"DRAFT",design,updatedAt:"first",title:design.title,flow:{events:[]}};
  await complete({row});
  q("[data-step=review]").click();
  click("stage");
  assert.equal(events.at(-1).payload.action,"STAGE");
  await complete({ok:false,error:"DOCUNET_STORAGE_EXPECTED_PDF"});
  assert.equal(events.at(-1).payload.action,"OPEN");
  await complete({row:{...row,updatedAt:"restored",releaseFailed:true}});
  assert.match(q("#dcNotice").textContent,/could not confirm the stored file is a PDF/);
  assert.equal(q("[data-dc=publish]"),null);
  click("stage");
  assert.equal(events.at(-1).payload.input.updatedAt,"restored");
  await complete({ok:false,error:"DOCUNET_PDF_ACCESS_FAILED"});
  await complete({row:{...row,updatedAt:"second",releaseFailed:true}});
  assert.match(q("#dcNotice").textContent,/could not authenticate with Adobe PDF Services/);
  assert.equal(q("[data-dc=publish]"),null);
  click("stage");
  await complete({row:{...row,staged:true,status:"STAGED",updatedAt:"verified"}});
  assert.match(q("[data-dc=publish]").textContent,/Publish to DocuNet/);
});

test("dragging a chapter carries its subsections and translations, then undo restores both editions",async t=>{
  const {q,w,click,complete,events}=await workspace(t);
  q('.dc-record[data-id="one"]').click();
  const sections=["First","Child","Last"].map((title,i)=>({title,body:"Text",depth:i===1?1:0}));
  const sv={title:"Handbok",header:{},fields:{},sections:sections.map(s=>({...s,title:"SV "+s.title}))};
  await complete({row:{id:"one",status:"DRAFT",updatedAt:"first",kind:"MANUAL",design:{
    kind:"MANUAL",language:"en",brand:"travels",title:"Service manual",fields:[],sections,translations:{sv},
    services:["ALL"],audiences:["ALL"],markets:["ALL"]}}});
  const item=i=>q('.dc-item[data-pos="'+i+'"]');
  const start=new w.Event("dragstart",{bubbles:true});
  start.dataTransfer={setData(){}};
  item(0).dispatchEvent(start);
  item(2).dispatchEvent(new w.Event("drop",{bubbles:true,cancelable:true}));
  assert.match(item(0).textContent,/Last/);
  click("undo");
  assert.match(item(0).textContent,/First/);
  click("redo");click("save");
  const {design}=events.at(-1).payload.input;
  assert.deepEqual(Array.from(design.sections,s=>s.title),["Last","First","Child"]);
  assert.deepEqual(Array.from(design.translations.sv.sections,s=>s.title),["SV Last","SV First","SV Child"]);
});

test("Translation Center preserves typed copy during fill, previews that language and keeps edits on stale save",async t=>{
  const {q,click,input,events,complete}=await workspace(t);
  q('[data-key="booking"]').click();
  click("translations");
  q('[data-tc="add"]').click();
  input('[data-unit="0"]',"Min bokningsbekräftelse");
  q('[data-tc="suggest"]').click();
  assert.equal(q('[data-unit="0"]').value,"Min bokningsbekräftelse");
  assert.equal(q('[data-unit="1"]').value,"Bokningsnummer");
  q('[data-tc="preview"]').click();
  const preview=events.at(-1).payload;
  assert.equal(preview.action,"DRAFT_PDF");
  assert.equal(preview.input.language,"sv");
  assert.equal(preview.input.design.translations.sv.title,"Min bokningsbekräftelse");
  await complete({ok:false,error:"CREATOR_EMPTY"});
  q('[data-tc="approve"]').click();
  const save=events.at(-1).payload;
  assert.equal(save.action,"SAVE");
  assert.equal(save.input.confirmed,true);
  assert.deepEqual([...save.input.approveLanguages],["sv"]);
  await complete({ok:false,error:"DOCUMENT_CHANGED_RELOAD"});
  assert.match(q("#tcNotice").textContent,/Reopen/);
  assert.equal(q('[data-unit="0"]').value,"Min bokningsbekräftelse");
  q('[data-tc="cancel"]').click();
  assert.equal(q("#translationCenter").hidden,true);
  click("translations");
  assert.ok(q('[data-tc="add"]'));
});

test("a policy approval is queued only for the exact reviewed text and sent with an explicit policy save",async t=>{
  const {q,reply,policy,input,events}=await workspace(t);
  q('[data-key="attention"]').click();q(".dc-record").click();
  const detail={...policy,status:"Draft",effectiveDate:"2026-12-01",sections:[
    {id:"A",title:"Purpose",bodyHtml:"",children:[]}
  ]};
  reply("POLICY_DETAIL",{ok:true,policy:detail,revisions:[]});
  q("#policyTranslationCenter").click();
  q('[data-tc="add"]').click();
  input('[data-unit="0"]',"Uniformspolicy");
  input('[data-unit="1"]',"Syfte");
  q('[data-tc="approve"]').click();
  q('[data-tc="apply"]').click();
  assert.match(q("#policyLanguages").textContent,/Approve on save/);
  assert.ok(!events.some(e=>e.type==="POLICY_SAVE_REQUEST"));
  q("#editorSave").click();
  const first=events.at(-1);
  assert.equal(first.type,"POLICY_SAVE_REQUEST");
  assert.deepEqual([...first.payload.approveLanguages],["sv"]);
  assert.equal(first.payload.confirmTranslation,true);
  assert.equal(first.payload.policy.editions.translations.sv.sections[0].title,"Syfte");
  reply("POLICY_ERROR",{error:"POLICY_CHANGED_RELOAD"});
  input("#content #title","Changed uniform policy");
  q("#editorSave").click();
  const retry=events.at(-1);
  assert.notEqual(first,retry);
  assert.equal(retry.type,"POLICY_SAVE_REQUEST");
  assert.equal(retry.payload.approveLanguages,undefined);
});

test("translation memory takes matching published wording only and does not silently replace existing text",async t=>{
  const {q,w}=await workspace(t);
  const d={kind:"REPORT",title:"Follow up",fields:[],sections:[],language:"en",translations:{sv:{title:""}}};
  const previous=structuredClone(d);
  previous.translations.sv.title="Uppföljning";
  let status="DRAFT";
  w.SkandiTranslations.open({root:q("#creator"),design:d,sources:[{...previous,id:"old",status:"PUBLISHED"}],
    load:async()=>({status,design:previous})});
  const load=async()=>{
    q("#tcMemory").value="old";
    q("#tcMemory").dispatchEvent(new w.Event("change",{bubbles:true}));
    await tick();
  };
  await load();
  assert.match(q("#tcNotice").textContent,/published edition/);
  assert.equal(q("[data-tc=suggest]"),null);
  status="PUBLISHED";
  await load();
  assert.equal(q('[data-unit="0"]').value,"");
  q("[data-tc=suggest]").click();
  assert.equal(q('[data-unit="0"]').value,"Uppföljning");
});

test("the review action sends only a revision lock, assignment and comment, without changing the individual copy requirement",async t=>{
  const {q,events,click,input,complete}=await workspace(t);
  q('[data-key="booking"]').click();
  click("save");
  const design=events.at(-1).payload.input.design;
  assert.equal(design.approval,true);
  const row={id:"X",kind:design.kind,status:"DRAFT",design,updatedAt:"first",title:design.title,flow:{events:[]}};
  await complete({row});
  q('[data-step=review]').click();
  input("#rvReviewer","QA1234");
  input("#rvNote","Check wording");
  q('[data-key="SUBMIT"]').click();
  const {action,input:args}=events.at(-1).payload;
  assert.equal(action,"SUBMIT");
  assert.equal(args.reviewer,"QA1234");
  assert.equal(args.comment,"Check wording");
  assert.equal(args.updatedAt,"first");
  assert.equal(args.design,undefined);
  assert.equal(args.confirmed,true);
  await complete({row:{...row,status:"IN_REVIEW",flow:{state:"IN_REVIEW",required:true,author:"AB1234",reviewer:"QA1234"}}});
  assert.equal(q("[data-dc=publish]"),null);
  assert.equal(q("[data-dc=save]"),null);
  assert.ok(q('[data-key="RECALL"]'));
  assert.match(q(".rv-panel").textContent,/individual copies · Required/);
});

test("policy review requests use the authenticated creator bridge and the locked editor cannot resave",async t=>{
  const {q,events,reply,policy,complete,input}=await workspace(t);
  q('[data-key="attention"]').click();q(".dc-record").click();
  const saved={...policy,status:"Draft",reviewAuthor:"AB1234",effectiveDate:"2026-10-12",active:false,
    sections:[{id:"one",title:"Arrival",bodyHtml:"<p>New text</p>",children:[]}]};
  reply("POLICY_DETAIL",{ok:true,policy:saved,revisions:[{revision_id:"R1",action:"SAVE",version_to:"1.0",created_at:"2026-09-01"}]});
  q('[data-view="history"]').click();
  input("#prReviewer","QA1234");
  q('[data-policy-review="SUBMIT"]').click();
  const {action,input:args}=events.at(-1).payload;
  assert.equal(action,"POLICY_REVIEW");
  assert.equal(args.reviewer,"QA1234");
  assert.equal(args.updatedAt,saved.updatedAt);
  assert.equal(args.decision,"SUBMIT");
  const pending={...saved,status:"In Review",releaseFlow:{state:"IN_REVIEW",required:true,reviewer:"QA1234",author:"AB1234"}};
  await complete({policy:pending});
  assert.ok(q('[data-policy-review="RECALL"]'));
  q('[data-view="editor"]').click();
  assert.equal(q("#title").disabled,true);
  assert.equal(q("#saveBtn").disabled,true);
  assert.equal(q("#publishBtn").disabled,true);
});

test("version comparison escapes both versions and highlights changes to choices, text, languages and approval rules",async t=>{
  const {q,w}=await workspace(t);
  const prev={title:"Terms",approval:true,sections:[{title:"Terms",body:"Bring your ID"}],
    translations:{sv:{title:"Villkor",sections:[]}},fields:[{key:"a",type:"choice",label:"Meals",options:["One","Two"]}]};
  const current=structuredClone(prev);
  current.title="<img src=x onerror=alert(1)>";
  current.approval=false;
  current.translations.sv.title="Nya villkor";
  current.fields[0].options.reverse();
  current.sections[0].body="Bring your passport";
  const saved={id:"A",title:current.title,design:current};
  w.SkandiRelease.creatorHistory(saved,{history:[{id:"A",updatedAt:"2026-12-15",events:[]},
    {id:"B",version:"2.1",updatedAt:"2026-12-12",events:[]}]},async id=>{
    assert.equal(id,"B");return {design:prev};
  });
  await tick();
  assert.equal(q("#rvDiff img"),null);
  assert.match(q("#rvDiff").textContent,/Nya villkor/);
  assert.match(q("#rvDiff").textContent,/Individual approval/);
  assert.match(q("#rvDiff").textContent,/Choices/);
  assert.match(q("#rvDiff").textContent,/passport/);
  assert.equal(q("#rvDiff h3").textContent,"5 differences");
});

test("the canvas keeps the header small, omits blank recipients and saves the selected point size",async t=>{
  const {q,events,click,input}=await workspace(t);
  q('[data-key="manual"]').click();
  input('[data-prop="title"]',"Crew handbook");
  input('[data-prop="code"]',"OPS01");
  input('[data-prop="owner"]',"Guest services");
  assert.equal(q("#dcLetterhead .sf-identity").textContent,"SKANDI Travels");
  assert.equal(q(".sf-letter-band").textContent,"");
  assert.match(q("#dcLetterFooter .sf-code").textContent,/OPS01.*1.0/);
  assert.equal(q("#dcLetterhead .sf-control,.sf-recipient"),null);
  assert.equal(q("#dcLetterFooter").firstElementChild.className,"sf-control");
  assert.equal(q(".sf-control").querySelectorAll(".sf-routing-row").length,3);
  assert.doesNotMatch(q(".sf-control").textContent,/Reference|Classification|—/);
  input('[data-prop="recipient"]',"Crew training");
  assert.equal(q(".sf-recipient .sf-routing-value").textContent,"Crew training");
  input('[data-prop="recipient"]',"");
  assert.equal(q(".sf-recipient"),null);
  q('[data-step="design"]').click();
  input('[data-prop="fontSize"]',"15");
  assert.equal(q(".dc-sheet").style.getPropertyValue("--sf-body"),"15pt");
  q('[data-step="sections"]').click();
  q('.dc-panel [data-rich-action="reference"]').click();
  assert.match(q(".dc-ref-results").textContent,/Responsibilities/);
  q(".dc-references").remove();
  click("save");
  const request=events.at(-1).payload;
  assert.equal(request.action,"SAVE");
  assert.equal(request.input.design.issuerDetails.fontSize,15);
  assert.equal(request.input.design.recipient,"");
});

test("forms keep document control after all answer boxes, without an addressee placeholder",async t=>{
  const {q,input,doc}=await workspace(t);
  q('[data-key="employment"]').click();
  input('[data-prop="code"]',"HR001");
  assert.equal(doc.querySelectorAll("#dcPage .sf-control").length,1);
  const last=q(".sf-sheet .sf-letter-foot");
  assert.ok(last.previousElementSibling.classList.contains("sf-group"));
  assert.match(last.textContent,/HR001/);
  assert.doesNotMatch(q(".sf-letter-wrap").textContent,/Controlled distribution|Recipient|Document control|Agreement parties/);
});

test("page count reflows in both directions without copying or replacing the live editor",async t=>{
  const {w,q,doc}=await workspace(t);
  let height=941,measure;
  w.CSS={supports:()=>true};
  w.ResizeObserver=class{constructor(callback){measure=callback;}observe(){}disconnect(){}};
  w.requestAnimationFrame=fn=>w.setTimeout(fn,0);
  w.cancelAnimationFrame=id=>w.clearTimeout(id);
  Object.defineProperties(w.HTMLElement.prototype,{
    clientWidth:{get(){return 794;}},
    offsetHeight:{get(){return this.classList.contains("dc-flow")?height:30;}}
  });
  q('[data-key="manual"]').click();
  const editor=q("#dcPage [data-live=body]");
  assert.ok(editor);
  for(const n of [1,3,2,1]){
    height=941+(n-1)*1147;
    measure();
    await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(doc.querySelectorAll("#dcPage .dc-paper").length,n);
    assert.equal(doc.querySelectorAll("#dcPage .dc-band").length,n);
    assert.ok([...doc.querySelectorAll("#dcPage .dc-band")].every(b=>b.childNodes.length===0));
    assert.equal(doc.querySelectorAll("#dcPage .dc-paper .sf-letterhead").length,n);
    assert.equal(doc.querySelectorAll("#dcPage .dc-paper .sf-member").length,n);
    assert.equal(doc.querySelectorAll("#dcPage .sf-control").length,1);
    assert.equal(q(".dc-flow").lastElementChild.className,"sf-control");
    assert.equal(q("#dcPage [data-live=body]"),editor);
    assert.equal(q(".dc-page-bar output").textContent,"1 / "+n);
  }
});

const designProfiles={
  form:{name:"Form",style:"form",fontSize:11,footerStyle:"standard",description:"Grouped fields"},
  certificate:{name:"Certificate",style:"letter",fontSize:14,footerStyle:"minimal",description:"Centred title"}
};
test("DC-03 tools stay hidden on older Wix backends",async t=>{
  const {q}=await workspace(t);
  q('[data-key="incident"]').click();
  q('[data-step="design"]').click();
  assert.equal(q('[data-dc="profiles"]'),null);
  assert.equal(q('[data-dc="blocks"]'),null);
  q('[data-step="fields"]').click();
  assert.equal(q("[data-placement]"),null);
});

test("a preset can be customized and undone without changing the document identity or issuer",async t=>{
  const {q,click,input,events}=await workspace(t,{designProfiles});
  q('[data-key="manual"]').click();
  input("[data-prop=title]","Training");
  q('[data-step="design"]').click();
  input("[data-prop=issuer]","Training team");
  click("profiles");
  assert.equal(q('[data-dc=profile][data-key=form]'),null);
  click("profile");
  assert.ok(q(".sf-certificate"));
  assert.equal(q("[data-prop=fontSize]").value,"14");
  click("undo");assert.equal(q(".sf-certificate"),null);
  click("redo");input("[data-prop=fontSize]","13");
  click("save");
  const {design}=events.at(-1).payload.input;
  assert.equal(design.kind,"MANUAL");
  assert.equal(design.title,"Training");
  assert.equal(design.brand,"travels");
  assert.equal(design.issuerDetails.issuer,"Training team");
  assert.equal(design.profile,"certificate");
  assert.equal(design.issuerDetails.fontSize,13);
  assert.equal(design.footerStyle,"minimal");
  assert.equal(design.toc,false);
});

test("block dialog escapes text and field placement survives reordering and direct label edits",async t=>{
  const {doc,q,input,click,events}=await workspace(t,{designProfiles});
  q('[data-key="incident"]').click();
  click("blocks");q('[data-kind=checklist]').click();
  input(".dc-block-dialog [name=first]","Check times\n<img src=x onerror=bad()>");
  q(".dc-block-dialog [type=submit]").click();
  assert.equal(doc.querySelectorAll('#dcPage ul[data-block=checklist] li').length,2);
  assert.equal(q("#dcPage li img"),null);
  click("paragraph");
  input('[data-live=body][data-pos="1"]',"Second instruction.");
  q('[data-dc=locate][data-key=fields][data-pos="2"]').click();
  input('.dc-panel [data-index="2"] [data-placement]',"section-0");
  const shape=()=>[...doc.querySelectorAll("#dcPage .sf-prose,#dcPage .sf-group")].map(n=>n.className);
  assert.deepEqual(shape().slice(0,3),["sf-prose","sf-group","sf-prose"]);
  assert.equal(q("#dcPage .sf-label").dataset.pos,"2");
  input("#dcPage .sf-label","Incident location");
  q('[data-dc=locate][data-key=sections][data-pos="0"]').click();
  click("remove");
  assert.match(q("#dcNotice").textContent,/Move the attached fields/);
  click("down");
  assert.deepEqual(shape().slice(0,3),["sf-prose","sf-prose","sf-group"]);
  click("save");
  const {design}=events.at(-1).payload.input;
  assert.equal(design.fields[0].label,"Incident date");
  assert.equal(design.fields[2].label,"Incident location");
  assert.match(design.fields[2].afterSection,/^ref-/);
  assert.equal(design.fields[2].afterSection,design.sections[1].anchor);
  assert.match(design.sections[1].bodyHtml,/data-block="checklist"/);
  assert.doesNotMatch(design.sections[1].bodyHtml,/<img/);
});

test("member answers follow their selected section and save by key, even when display order changes",t=>{
  const {reply,start,q,events,doc}=page(t,"skandi-embeds/document-filler/skandi-document-filler");
  start();
  const properties={form_end:{label:"Comment",type:"string",customerEditable:true},
    form_start:{label:"Name",type:"string",customerEditable:true}};
  const grid={form_end:{width:6,group:"Notes"},form_start:{width:6,group:"Traveler",afterSection:"ref-trip"}};
  reply("DOCUMENT_FILLER_LOAD",{instance:{id:"x",version:1,updated_at:"now",status:"DRAFT"},
    definition:{name:"Example",field_schema:{properties},layout:{kind:"FORM",style:"form",booking:true,grid},
      instructions:[{title:"Travel",anchor:"ref-trip",bodyHtml:'<blockquote data-block="important" onclick="bad()">Read this</blockquote>'},
        {title:"Other",bodyHtml:'<p data-block="important">Note</p>'}]},editable:true});
  assert.equal(q(".sf-rich-content blockquote").dataset.block,"important");
  assert.equal(q(".sf-rich-content p").hasAttribute("data-block"),false);
  assert.equal(q(".sf-rich-content [onclick]"),null);
  const cells=[...doc.querySelectorAll(".sf-cell")];
  assert.deepEqual(cells.map(c=>c.dataset.fieldKey),["form_start","form_end"]);
  cells[0].querySelector("input").value="Test traveler";
  cells[1].querySelector("input").value="Confirmed";
  q("#saveAnswers").click();
  assert.deepEqual({...events.at(-1).payload.fields},{form_start:"Test traveler",form_end:"Confirmed"});
});

test("a standalone block leaves subsequent section numbers intact and can be inserted at a paragraph caret",async t=>{
  const {q,doc,click,w,input,events}=await workspace(t,{designProfiles});
  q('[data-key="manual"]').click();input("[data-prop=title]","Handout");
  click("blocks");q("[data-kind=caption]").click();input(".dc-block-dialog [name=first]","Arrival");
  q(".dc-block-dialog [type=submit]").click();
  q(".dc-block-dialog").remove();
  q('[data-dc=insert][data-key=sections]').click();
  assert.equal(q('[data-live=title][data-pos="3"]').dataset.prefix,"3. ");
  const editor=q('.dc-panel [data-index="3"] [data-dc-rich]');
  editor.innerHTML="<p>BeforeAfter</p>";
  const range=doc.createRange();
  range.setStart(editor.firstChild.firstChild,6);range.collapse(true);
  w.getSelection().removeAllRanges();w.getSelection().addRange(range);
  doc.dispatchEvent(new w.Event("selectionchange"));
  q('.dc-panel [data-index="3"] [data-rich-action=blocks]').click();
  q("[data-kind=facts]").click();input(".dc-block-dialog [name=first]","Date\nCity");
  input(".dc-block-dialog [name=second]","Today");
  assert.equal(q(".dc-block-dialog [type=submit]").disabled,true);
  input(".dc-block-dialog [name=second]","Today\nStockholm");
  q(".dc-block-dialog [type=submit]").click();
  click("save");
  const sections=events.at(-1).payload.input.design.sections;
  assert.equal(sections[2].standalone,true);
  assert.match(sections[3].bodyHtml,/<p>Before<\/p><table data-block="facts">.*<th>City<\/th><td>Stockholm<\/td>.*<\/table><p>After<\/p>/);
});

test("DC-04 authors can choose and reorder customer columns, preview examples and save only the binding",async t=>{
  const bookingTables=Function(read("src/backend/SKANDI_CORE/documentBookingTables.js").replace(/^export /gm,"")+";return bookingTables;")();
  const {q,input,click,doc,events,complete}=await workspace(t,{bookingTables});
  q('[data-key="booking"]').click();
  click("tables");
  assert.equal(doc.querySelectorAll('[data-dc=add-table]').length,4);
  q('[data-dc=add-table][data-key=passengers]').click();
  const headers=()=>[...doc.querySelectorAll("#dcPage .dc-table-outline th")].map(el=>el.textContent);
  assert.deepEqual(headers(),["First name","Last name"]);
  assert.equal(q("[data-live=body]"),null);
  q('[data-dc=move-column][data-key=family][data-by="-1"]').click();
  assert.deepEqual(headers(),["Last name","First name"]);
  q("[data-column=given]").click();
  assert.equal(q("[data-column=family]").disabled,true);
  assert.deepEqual(headers(),["Last name"]);
  q("[data-column=given]").click();
  q("[data-require-rows]").click();
  click("test");
  input("[data-examples=passengers] [data-example-cell=given]","TestName");
  click("add-example");
  input(".dc-example:nth-child(2) [data-example-cell=family]","TestFamily");
  click("add-example");
  q(".dc-example:nth-child(3) [data-dc=remove-example]").click();
  click("test-pdf");
  const preview=events.at(-1).payload;
  assert.equal(preview.action,"DRAFT_PDF");
  assert.equal(preview.input.sampleRows.passengers.length,2);
  assert.equal(preview.input.sampleRows.passengers[0].given,"TestName");
  assert.equal(preview.input.sampleRows.passengers[1].family,"TestFamily");
  await complete({ok:false,error:"CREATOR_UNCONFIRMED"});
  click("save");
  const {action,input:data}=events.at(-1).payload;
  assert.equal(action,"SAVE");
  assert.deepEqual(JSON.parse(JSON.stringify(data.design.sections[0].repeat)),{source:"passengers",columns:["family","given"],required:true});
  assert.doesNotMatch(JSON.stringify(data),/TestName|TestFamily|sampleRows/);
});

test("DC-04 hides table tools on a backend without the table catalog",async t=>{
  const {q}=await workspace(t);
  q('[data-key="booking"]').click();
  assert.equal(q("[data-dc=tables]"),null);
});

test("records, legacy forms and exported policies use a blank bar and the configured issuer",t=>{
  const {w,doc,reply}=page(t,"riaintra-embeds/policy-control/skandi-policy-control");
  const host=doc.createElement("div"),layout={kind:"FORM",header:{confidential:true},language:"sv"};
  w.SkandiForm.mount(host,{layout,fields:[],number:"QA-01",version:"2"});
  assert.equal(host.querySelector(".sf-letter-band").childNodes.length,0);
  assert.match(host.querySelector(".sf-code").textContent,/QA-01.*v2.*Konfidentiellt/);
  host.replaceChildren();
  w.SkandiForm.decorateRecord(host,{layout:{style:"record",letterhead:{brand:"altea",issuer:"Test issuer",footerStyle:"minimal"}}});
  assert.equal(host.querySelector(".sf-letter-band").childNodes.length,0);
  assert.equal(host.querySelector(".sf-brand").dataset.brand,"altea");
  assert.equal(host.querySelector(".sf-member"),null);
  reply("SKANDI_MASTER_ASSETS",{logos:{customerFooter:"https://example.test/mark",groupMemberNavy:"https://example.test/member"}});
  const out=doc.implementation.createHTMLDocument("Policy");
  out.body.innerHTML="<div></div><div></div>";
  w.SkandiForm.decoratePolicy(out.body.firstChild,out.body.lastChild,{documentId:"T1",letterhead:{
    issuer:"Sample issuer",office:"Sample office",contact:"test@example.test"}});
  assert.equal(out.querySelector(".sf-letter-band").childNodes.length,0);
  assert.equal(out.querySelector(".sf-identity").textContent,"Sample issuer");
  assert.equal(out.querySelector(".sf-letterhead img").src,"https://example.test/mark");
  assert.equal(out.querySelector(".sf-member img").src,"https://example.test/member");
  assert.deepEqual([...out.querySelectorAll(".sf-contact")].map(x=>x.textContent),["Sample office","test@example.test"]);
});

const sharedNotice={id:"lib1",category:"Privacy notices",title:"Notice",revision:1,language:"en",languages:["en","sv"],
  updatedAt:"2026-12-24",copies:{en:{title:"Notice",bodyHtml:"<p>Read in DocuNet.</p>"},sv:{title:"Meddelande",bodyHtml:"<p>Läs i DocuNet.</p>"}}};
async function chooseShared({q,events,complete},item=sharedNotice){
  assert.equal(events.at(-1).payload.action,"SHARED_LIST");
  await complete({items:[item],categories:["Privacy notices"],canCreate:true});
  q("[data-sc=get]").click();
  assert.equal(events.at(-1).payload.action,"SHARED_GET");
  await complete({item});
  assert.equal(events.at(-1).payload.action,"SHARED_USAGE");
  await complete({documents:[],restricted:0});
}

test("a failed usage lookup shows an explicit retry without reporting a document as unused",async t=>{
  const {click,complete,q,events}=await workspace(t,{sharedContent:true});
  click("library");
  await complete({items:[sharedNotice],categories:["Privacy notices"],canCreate:true});
  q("[data-sc=get]").click();
  await complete({item:sharedNotice});
  await complete({ok:false,error:"CREATOR_SHARED_UNAVAILABLE"});
  assert.match(q("#dcShared [role=alert]").textContent,/Could not load/);
  assert.doesNotMatch(q("#dcShared").textContent,/No linked documents/);
  q("[data-sc=usage]").click();
  assert.equal(events.at(-1).payload.action,"SHARED_USAGE");
  await complete({documents:[{id:"one",title:"Service manual",status:"DRAFT",revision:1}],restricted:1});
  assert.match(q("#dcShared").textContent,/Service manual/);
  assert.match(q("#dcShared").textContent,/1 additional private/);
  assert.equal(q("[data-sc=usage]"),null);
});

test("DC-05 inserts a reusable section and offers edits for review without altering the draft until accepted",async t=>{
  const p=await workspace(t,{sharedContent:true}),{q,click,events,complete}=p;
  q('[data-key="booking"]').click();
  click("library");await chooseShared(p);
  q("[data-sc=insert]").click();
  assert.match(q("#dcPage").textContent,/Read in DocuNet/);
  const revised=structuredClone(sharedNotice);
  revised.revision=2;revised.copies.en.bodyHtml="<p>Revised copy.</p>";
  click("library");await chooseShared(p,revised);
  assert.match(q("#dcShared").textContent,/Revised copy/);
  assert.doesNotMatch(q("#dcPage").textContent,/Revised copy/);
  q("[data-sc=update]").click();
  assert.match(q("#dcPage").textContent,/Revised copy/);
  click("save");
  const design=events.at(-1).payload.input.design;
  assert.equal(design.sections[0].shared.revision,2);
  assert.equal(design.sections[0].shared.id,"lib1");
  assert.doesNotMatch(JSON.stringify(design),/Meddelande/);
  await complete({row:{id:"saved",kind:"CONFIRMATION",status:"DRAFT",updatedAt:"first",design}});
});

test("the same library inserts a translated policy section by stable ID through explicit policy save",async t=>{
  const p=await workspace(t,{sharedContent:true}),{q,reply,policy,events}=p;
  q('[data-key="attention"]').click();q(".dc-record").click();
  const detail={...policy,status:"Draft",effectiveDate:"2026-12-01",
    editions:{language:"en",translations:{sv:{title:"Uniformspolicy",sections:[]}}},sections:[]};
  reply("POLICY_DETAIL",{ok:true,policy:detail,revisions:[]});
  q("#policyShared").click();await chooseShared(p);
  q("[data-sc=insert]").click();
  assert.equal(events.at(-1).payload.action,"SHARED_USAGE");
  q("#editorSave").click();
  assert.equal(events.at(-1).type,"POLICY_SAVE_REQUEST");
  const saved=events.at(-1).payload.policy;
  const section=saved.sections.at(-1);
  assert.equal(section.title,"Notice");
  assert.equal(saved.editions.shared[0].sectionId,section.id);
  assert.equal(saved.editions.translations.sv.sections.at(-1).title,"Meddelande");
});

test("sentence review identifies only new wording, flags protected names and offers approved shared text",async t=>{
  const {q,w,complete,events}=await workspace(t,{sharedContent:true});
  const saved={kind:"REPORT",title:"Notice",fields:[],sections:[{title:"Notice",bodyHtml:"<p>Look here. Save this.</p>"}],
    language:"en",translations:{sv:{title:"",sections:[{title:"Info",bodyHtml:"<p>Läs här.</p>"}]}}};
  const design=structuredClone(saved);design.sections[0].bodyHtml="<p>Look here. Read in DocuNet. Save this.</p>";
  w.SkandiTranslations.open({root:q("#creator"),design,saved});
  assert.equal(q(".tc-changes mark").textContent,"Read in DocuNet.");
  assert.match(q(".tc-term-check:not([hidden])").textContent,/DocuNet/);
  q('[data-tc=approve]').click();
  assert.match(q("#tcNotice").textContent,/protected/);
  q('[data-tc=shared]').click();
  await complete({items:[sharedNotice]});
  const sel=q("#tcShared");sel.value=sharedNotice.id;sel.dispatchEvent(new w.Event("change",{bubbles:true}));
  assert.equal(events.at(-1).payload.action,"SHARED_GET");
  await complete({item:sharedNotice});
  assert.equal(q('[data-unit="0"]').value,"");
  q('[data-tc=suggest]').click();
  assert.equal(q('[data-unit="0"]').value,"Meddelande");
});

test("DC-06 a reviewer can locate a due assignment and attach a comment to the saved section",async t=>{
  const due=new Date().toISOString().slice(0,10);
  const row={id:"assigned",title:"Arrival",kind:"MANUAL",code:"MAN1",due,status:"IN_REVIEW",updatedAt:"first",assigned:true,
    flow:{author:"QA1234",reviewer:"AB1234",state:"IN_REVIEW",required:true,due},
    design:{title:"Arrival",kind:"MANUAL",code:"MAN1",language:"en",revision:"2.1",fields:[],
      requiresAcknowledgement:true,services:[],audiences:[],markets:[],sections:[{reviewId:"stable",title:"Station",body:"New text"}]}};
  const {q,complete,events,input}=await workspace(t,{revisionManagement:true,inbox:[row],reviewActor:"AB1234"});
  q("[data-key=reminders]").click();
  assert.match(q(".dc-record").textContent,/Due today/);
  q(".dc-record").click();await complete({row});
  assert.match(q(".rv-panel").textContent,/acknowledge each new/);
  assert.equal(q("[data-key=REMIND]"),null);
  q("#rvSection").value="stable";
  input("#rvNote","Check the station.");
  q("[data-key=COMMENT]").click();
  const message=events.at(-1).payload;
  assert.equal(message.action,"COMMENT");
  assert.equal(message.input.sectionId,"stable");
  assert.equal(message.input.assigned,true);
  assert.equal(message.input.design,undefined);
  const section={sectionId:"stable",number:"1",title:"Station <em>"};
  await complete({row:{...row,flow:{...row.flow,events:[{action:"COMMENT",by:"AB1234",section,comment:message.input.comment}]}}});
  assert.equal(q(".rv-anchor").textContent,"Section 1 · Station <em>");
  assert.equal(q(".rv-anchor em"),null);
});

test("comparison shows separate word changes and restores through a verified version reference",async t=>{
  const {q,w}=await workspace(t);
  const before={title:"Original",sections:[{reviewId:"id1",title:"Travel",body:"Meet at gate A with bags before noon."},
    {title:"Table",repeat:{source:"flights",columns:["date","number"]}}]};
  const design=structuredClone(before);
  design.sections[0].body="Meet at gate B with bags before midnight.";
  design.sections[1].repeat.columns.reverse();
  let request;
  w.SkandiRelease.creatorHistory({id:"new",title:design.title,design,status:"PUBLISHED"},{history:[
    {id:"new",version:"2.0",status:"PUBLISHED",updatedAt:"2026-12-25",events:[]},
    {id:"old",version:"1.0",status:"SUPERSEDED",updatedAt:"2026-12-12",events:[]}]},
    async()=>({design:before}),(...args)=>{request=args;});
  await tick();
  assert.equal(q("#rvDiff h3").textContent,"2 differences");
  assert.match(q("#rvDiff").textContent,/Booking table/);
  assert.match(q("#rvVersion").textContent,/Superseded/);
  assert.deepEqual([...q("#rvDiff").querySelectorAll("mark")].slice(0,4).map(m=>m.textContent),["A","noon","B","midnight"]);
  q("#rvRestoreButton").click();
  assert.equal(request,undefined);
  q("#rvReason").value="Return to old wording";
  q("#rvRestoreButton").click();await tick();
  assert.deepEqual(request,["old","Return to old wording"]);
});

test("policy register opens a separate revision, compares with the publication and accepts the confirmed live ID",async t=>{
  const {q,reply,policy,events,complete}=await workspace(t,{revisionManagement:true});
  q('[data-key="attention"]').click();q(".dc-record").click();
  const live={...policy,version:"1.0",active:true,slug:"sample",sections:[{id:"one",title:"Terms",bodyHtml:"<p>Old</p>",children:[]}]};
  reply("POLICY_DETAIL",{ok:true,policy:live,revisions:[]});
  assert.equal(q("#saveBtn").disabled,true);
  q('[data-view="history"]').click();
  q("[data-policy-review=REVISE]").click();
  assert.equal(events.at(-1).payload.input.decision,"REVISE");
  const draft={...live,_id:"DCR-draft",policyId:"DCR-draft",status:"Draft",active:false,version:"1.1",updatedAt:"lock",
    replacement:{policyId:policy._id,version:"1.0"},reviewAuthor:"AB1234",
    releaseFlow:{state:"CHANGES",required:true,author:"AB1234"},editions:{language:"en",translations:{}}};
  await complete({policy:draft});
  assert.equal(q("#saveBtn").disabled,false);
  assert.equal(q("#slug").disabled,true);
  assert.equal(q("#publishBtn").disabled,true);
  q('[data-view="history"]').click();
  q("#prCompare").click();
  assert.equal(events.at(-1).payload.input.revisionId,"@published");
  await complete({design:live,current:draft});
  q("#rvClose").click();
  reply("POLICY_DETAIL",{ok:true,policy:{...draft,status:"Approved",releaseFlow:{...draft.releaseFlow,state:"APPROVED"}},revisions:[]});
  q("#publishBtn").click();
  assert.equal(events.at(-1).payload._id,"DCR-draft");
  reply("POLICY_SAVED",{ok:true,policy:{...live,version:"1.1"},message:"Approved revision published."});
  assert.equal(q("#publishBtn").disabled,true);
  assert.ok(q("[data-policy-review=REVISE]"));
});

const delivery={
  version:"1.0",checkedAt:"2026-12-24T06:00:00Z",publishedAt:"2026-12-22T08:00:00Z",
  checks:[{label:"PDF",ok:true,detail:"Rendered"}],
  destinations:[{name:"DocuNet",status:"available",detail:"Assigned staff",href:"https://example.test/staff/reader?documentId=ops"}]
};

test("Distribution uses the saved identity on locked releases and discards old evidence on retry",async t=>{
  const {q,click,complete,events}=await workspace(t,{releaseChecks:true,distribution:true});
  q('.dc-record[data-id="one"]').click();
  const design={kind:"MANUAL",language:"en",brand:"travels",title:"Guide",revision:"1.0",
    fields:[],sections:[{title:"Safety",body:"Checklist"}],code:"OPS01A",owner:"Crew",
    category:"Operations",services:["ALL"],audiences:["OPS"],markets:["ALL"]};
  await complete({row:{id:"one",kind:design.kind,status:"PUBLISHED",design,updatedAt:"saved",title:design.title,
    receipt:{destination:"DocuNet",version:"1.0"},flow:{events:[]}}});
  q('[data-step="distribution"]').click();
  assert.equal(events.at(-1).payload.action,"DISTRIBUTION");
  assert.deepEqual({...events.at(-1).payload.input},{id:"one",updatedAt:"saved"});
  await complete({report:delivery});
  assert.equal(q("#dcDistribution a").href,delivery.destinations[0].href);
  assert.match(q("#dcDistribution").textContent,/Version 1\.0 · Published/);
  click("verify-distribution");
  assert.equal(q("#dcDistribution a"),null);
  await complete({ok:false,error:"DOCUMENT_CHANGED_RELOAD"});
  assert.equal(q("#dcDistribution a"),null);
  assert.ok(q("#dcDistribution").textContent);
  q('[data-step="review"]').click();
  assert.ok(q('[data-dc="check-release"]'));
  assert.ok(!events.some(e=>["PUBLISH","STAGE"].includes(e.payload.action)));
});

test("policy distribution uses the policy revision and ignores a result after leaving the tab",async t=>{
  const {q,reply,policy,events,complete}=await workspace(t,{revisionManagement:true,distribution:true});
  q('[data-key="attention"]').click();q(".dc-record").click();
  reply("POLICY_DETAIL",{ok:true,policy:{...policy,version:"1.0",active:true,slug:"sample"},revisions:[]});
  q('[data-view="distribution"]').click();
  assert.equal(events.at(-1).payload.action,"POLICY_DISTRIBUTION");
  assert.deepEqual({...events.at(-1).payload.input},{policyId:policy._id,updatedAt:policy.updatedAt});
  q('[data-view="history"]').click();
  await complete({report:delivery});
  assert.equal(q("#policyDistribution"),null);
  q('[data-view="distribution"]').click();
  await complete({report:{...delivery,destinations:[{name:"<img>",detail:"Link",status:"attention",href:"javascript:alert(1)"}]}});
  assert.equal(q("#policyDistribution a, #policyDistribution img"),null);
  assert.match(q("#policyDistribution").textContent,/Needs attention/);
});

test("Document Control entry points only view a version or filter the current definition list",t=>{
  const boot=(options)=>{
    const p=page(t,"riaintra-embeds/document-control/skandi-document-control");
    p.start();
    p.reply("DOCUMENT_CONTROL_BOOTSTRAP",{definitions:[
      {code:"OPS01",active:true,collection:"reports",name:"Incident report",template_version:"1.2"},
      {code:"OLD",active:false,collection:"reports",name:"Expired report"},
      {code:"HR",active:true,collection:"agreements",name:"Employee agreement"}
    ],...options},p.events.at(-1).requestId);
    return p;
  };
  const a=boot({collection:"reports"});
  assert.match(a.q("#tbody").textContent,/Incident report/);
  assert.doesNotMatch(a.q("#tbody").textContent,/Expired|Employee/);
  const h=boot({collection:"agreements"});
  assert.match(h.q("#tbody").textContent,/Employee agreement/);
  assert.doesNotMatch(h.q("#tbody").textContent,/report/);
  const b=boot({templateCode:"OPS01",templateVersion:"1.2"});
  assert.equal(b.events.at(-1).type,"DOCUMENT_CONTROL_VIEW");
  assert.deepEqual({...b.events.at(-1).payload},{code:"OPS01",templateVersion:"1.2"});
  const invalid=boot({templateCode:"OPS01",templateVersion:""});
  assert.equal(invalid.events.length,1);
  const instance=boot({openDocumentId:"existing",templateCode:"OPS01",templateVersion:"1.2"});
  assert.deepEqual({...instance.events.at(-1).payload},{documentId:"existing"});
});

test("OPS Control rechecks the authorized app and only opens the report list",async()=>{
  const paths=[],messages=[];
  let handle,ready;
  const html={onMessage:f=>{handle=f;},postMessage:m=>messages.push(m)};
  const $w=id=>{assert.equal(id,"#opsControlEmbed");return html;};
  $w.onReady=fn=>{ready=fn;};
  const SITE_MAP={documentControl:"/staff/docs"};
  const session={authorized:true,apps:[{id:"document-control",path:SITE_MAP.documentControl}]};
  const controller=read("src/pages/OPS Control.uposx.js").replace(/^import .*$/gm,"");
  const env={$w,SITE_MAP,wixLocationFrontend:{to:path=>paths.push(path)},getStaffPortalSession:async()=>session,
    getOpsControlBootstrap:async()=>({ok:true}),console:{error:()=>{}}};
  Function(...Object.keys(env),controller)(...Object.values(env));
  ready();await tick();
  assert.equal(messages.at(-1).payload.canOpenReports,true);
  const open=()=>handle({data:{source:"SKANDI_OPS_CONTROL",type:"OPS_OPEN_REPORTS",payload:{path:"/unsafe"}}});
  await open();
  assert.deepEqual(paths,["/staff/docs?collection=reports"]);
  session.apps=[];
  await open();
  assert.equal(messages.at(-1).type,"OPS_ERROR");
  assert.equal(paths.length,1);
});

test("a lost publication response reconciles the saved revision and opens Distribution without a second write",async t=>{
  const {q,click,complete,events}=await workspace(t,{releaseChecks:true,distribution:true});
  q('.dc-record[data-id="one"]').click();
  const design={kind:"MANUAL",language:"en",brand:"travels",title:"Guide",revision:"1.0",
    fields:[],sections:[{title:"Safety",body:"Checklist"}],code:"OPS01A",owner:"Crew",
    category:"Operations",services:["ALL"],audiences:["OPS"],markets:["ALL"]};
  const staged={id:"one",kind:design.kind,status:"STAGED",staged:true,design,updatedAt:"staged",title:"Guide",
    receipt:{destination:"DocuNet",version:"1.0"},flow:{events:[]}};
  await complete({row:staged});
  click("publish");
  assert.equal(events.at(-1).payload.action,"PUBLISH");
  await complete({ok:false,error:"CREATOR_UNCONFIRMED"});
  assert.equal(events.at(-1).payload.action,"OPEN");
  await complete({row:{...staged,status:"PUBLISHED",staged:false,updatedAt:"published"}});
  assert.equal(events.at(-1).payload.action,"DISTRIBUTION");
  assert.equal(events.at(-1).payload.input.updatedAt,"published");
  await complete({report:delivery});
  assert.equal(q("#dcDistribution a").href,delivery.destinations[0].href);
  assert.equal(events.filter(e=>e.payload?.action==="PUBLISH").length,1);
});
