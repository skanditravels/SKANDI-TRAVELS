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

async function workspace(t){
  const p=page(t,"riaintra-embeds/policy-control/skandi-policy-control");
  const {w,reply,events,start,q}=p;
  w.confirm=()=>true;
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.eval(read("riaintra-embeds/policy-control/skandi-rich-sections.js"));
  w.eval(read("riaintra-embeds/policy-control/skandi-translation-center.js"));
  w.eval(read("riaintra-embeds/policy-control/skandi-document-creator.js"));
  start();
  const policy={_id:"policy",title:"Uniform policy",documentId:"UC1",owner:"Uniform team",status:"Published",
    scope:"internal",updatedAt:"2025-01-01",reviewDate:"2025-03-01",sections:[]};
  reply("POLICY_BOOTSTRAP",{ok:true,profile:{skId:"AB1234"},editions:true,translationCenter:true,policies:[policy]});
  const complete=async result=>{
    const requestId=events.at(-1).payload.requestId;
    reply("CREATOR_RESULT",{requestId,result:{ok:true,...result}});
    await tick();
  };
  await complete({rows:[{id:"one",kind:"MANUAL",status:"DRAFT",title:"Service manual",owner:"Crew",code:"TRAIN-2"}],
    categories:["Operations"],caps:{manual:true,template:true},editions:true,translationCenter:true,manualLetterhead:true,formHeadings:true,
    actualPreview:true,richSections:true,bookingSources:{reference:"Booking reference",currency:"Currency",total:"Booking total",
      date:"Booking created",status:"Booking status",hotel:"Hotel name"}});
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
