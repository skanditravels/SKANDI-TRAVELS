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
