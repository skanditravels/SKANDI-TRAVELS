import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {setImmediate} from "node:timers/promises";
import {inventory} from "../scripts/lib/inventory.mjs";
import {compilePage} from "../scripts/lib/compile.mjs";
import {SITE_MAP} from "../src/public/siteMap.js";

const {JSDOM}=createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
const root=fileURLToPath(new URL("..",import.meta.url));
const {rows}=await inventory(root);
const read=path=>readFile(root+"/"+path,"utf8");
function run(source,bindings,names=[]){
  const code=source.replace(/^import\s+[^;]+;\n/gm,"").replace(/^export /gm,"");
  return new Function(...Object.keys(bindings),code+"\nreturn {"+names.join(",")+"};")(...Object.values(bindings));
}
const core=await read("src/backend/SKANDI_CORE/documentControl.js");
const vehicle={id:"v1",display_name:"<em>Coach</em>",base_code:"JFK"};
const rule={requirement_code:"INSP",name:"Inspection",applicability:{subject_types:["VEHICLE"]}};
const review={subject:{id:"v1",type:"VEHICLE",name:"forged"},requirementCode:"INSP",referenceNumber:"A",
  evidenceReviewed:true,expectedId:null,expectedVerifiedAt:null,noExpiry:true};
function fixture(){
  const f={session:{permissionKeys:["transport-compliance"],profile:{skId:"AB1234"}},
    tables:{ops_transport_vehicles:[vehicle],ops_transport_staff:[{employee_id:"DR1234"}],
      compliance_requirements:[rule,{requirement_code:"UNSCOPED",name:"Check use",applicability:{}}],compliance_records:[]},
    writes:[]};
  async function restRequest(r){
    const table=f.tables[r.table];
    assert.ok(table,r.table);
    if(!r.method)return structuredClone(table);
    f.writes.push(r);
    if(f.race)return [];
    const record={id:"rec",...table[0],...r.body};
    table[0]=record;
    return [record];
  }
  return Object.assign(f,run(core,{restRequest,requireStaffPortalSessionCore:async()=>f.session},
    ["getTransportComplianceBootstrapCore","verifyTransportComplianceCore"]));
}
async function page(t,key,id,bindings){
  const item=rows.find(r=>r.key===key);
  assert.deepEqual(item.embedIds,[id]);
  assert.equal(item.requiresStaff,true);
  assert.equal(item.route,SITE_MAP[key]);
  const dom=new JSDOM(await compilePage(root,item),{url:"https://widget.example",runScripts:"outside-only"});
  t.after(()=>dom.window.close());
  const w=dom.window,doc=w.document,posts=[];
  let handler;
  const $w=selector=>{
    assert.equal(selector,id);
    return {onMessage:fn=>{handler=fn;},postMessage:data=>w.dispatchEvent(new w.MessageEvent("message",{source:w,data}))};
  };
  $w.onReady=fn=>fn();
  run(await read(item.controller),{$w,SITE_MAP,...bindings});
  w.postMessage=m=>{posts.push(m);handler({data:m});};
  w.eval(doc.querySelector('script[data-skandi-part="'+item.slug+'"]').textContent);
  await setImmediate();
  return {doc,posts,handler,w};
}
test("internal policy deep link accepts published staff content only, clears failed refresh and returns to the hub",async t=>{
  const paths=[],slugs=[];
  let result={ok:true,document:{active:true,scope:"internal",status:"Published",slug:"travel",title:"Travel policy",version:"1.2",
    pdfUrl:"https://example.test/obsolete.pdf",pdfStatus:"pending",
    sections:[{title:"<b>Section</b>",bodyHtml:'<p onclick="bad()">Hello <strong>team</strong></p><svg onload="bad()"></svg><script>bad()</script><a href="javascript:bad()">Unsafe</a>',
      children:[{title:"Child",bodyHtml:"<p>Details</p>"}]}]}};
  const {doc,handler}=await page(t,"internalPolicies","#internalLegalPolicyEmbed",{
    preferredDocumentLanguage:()=>"en",wixLocation:{query:{slug:"travel"},to:path=>paths.push(path)},
    getInternalLegalDocument:async({slug})=>{slugs.push(slug);return result;}
  });
  assert.deepEqual(slugs,["travel"]);
  assert.equal(doc.querySelector("#pageTitle").textContent,"Travel policy");
  assert.equal(doc.querySelectorAll("#sidebarToc li").length,2);
  assert.equal(doc.querySelector("#section-1 strong").textContent,"team");
  assert.equal(doc.querySelector("#section-1 svg,#section-1 script,#section-1 [onclick],#section-1 a[href],#section-1 b"),null);
  assert.equal(doc.querySelector("#downloadBtn").hidden,true);
  await handler({data:{source:"other",type:"LEGAL_DOCUMENT_BACK"}});
  assert.equal(paths.length,0);
  result.document.status="Draft";
  doc.querySelector("#refreshBtn").click();
  await setImmediate();
  assert.equal(doc.querySelector("#policyContent"),null);
  assert.equal(doc.querySelector("#printBtn").disabled,true);
  doc.querySelector("#backLink").click();
  assert.deepEqual(paths,[SITE_MAP.legalInternal]);
});
test("policy page without a slug returns to the canonical internal hub",async t=>{
  const paths=[];
  await page(t,"internalPolicies","#internalLegalPolicyEmbed",{wixLocation:{query:{},to:path=>paths.push(path)}});
  assert.deepEqual(paths,[SITE_MAP.legalInternal]);
});
test("OPS subjects exist without prior evidence and transport checks do not imply dispatch clearance",async()=>{
  const f=fixture();
  const first=await f.getTransportComplianceBootstrapCore();
  assert.equal(first.subjects.length,2);
  assert.equal(first.records.length,0);
  await f.verifyTransportComplianceCore(review);
  const state=await f.getTransportComplianceBootstrapCore();
  assert.equal(state.records[0].effectiveStatus,"VERIFIED");
  assert.equal(state.subjects[0].dispatchBlocked,true);
  assert.equal(f.writes[0].body.metadata.subject_name,vehicle.display_name);
  assert.equal(f.writes[0].body.verified_by,"AB1234");
  assert.equal(f.writes[0].query.on_conflict,"requirement_code,subject_type,subject_id");
  f.tables.compliance_records[0].expires_at="2000-01-01";
  assert.equal((await f.getTransportComplianceBootstrapCore()).records[0].effectiveStatus,"EXPIRED");
});
test("verification refuses missing evidence, unknown subjects, invalid dates and concurrent changes",async()=>{
  const f=fixture();
  for(const change of [{subject:{id:"other",type:"VEHICLE"}},{subject:{id:"DR1234",type:"DRIVER"}},
    {requirementCode:"inactive"},{referenceNumber:" "},{noExpiry:false},{evidenceReviewed:false},
    {expiresAt:"2099-02-30"},{expiresAt:"2000-01-01"},{issuedAt:"2099-01-01"}]){
    await assert.rejects(f.verifyTransportComplianceCore({...review,...change}),/COMPLIANCE_/);
  }
  assert.equal(f.writes.length,0);
  const {record}=await f.verifyTransportComplianceCore(review);
  await assert.rejects(f.verifyTransportComplianceCore(review),/COMPLIANCE_CHANGED/);
  f.race=true;
  await assert.rejects(f.verifyTransportComplianceCore({...review,expectedId:record.id,expectedVerifiedAt:record.verified_at}),/COMPLIANCE_CHANGED/);
  assert.equal(f.writes.at(-1).query.verified_at,"eq."+record.verified_at);
  f.session={allowedApps:["documents"]};
  await assert.rejects(f.verifyTransportComplianceCore(review),/ACCESS_REQUIRED/);
});
test("compiled ALTEA review keeps record identity through Wix and refreshes after a confirmed write",async t=>{
  const f=fixture();
  const {doc,posts}=await page(t,"transportCompliance","#transportComplianceHtml",{
    getTransportComplianceBootstrap:f.getTransportComplianceBootstrapCore,verifyTransportCompliance:f.verifyTransportComplianceCore
  });
  assert.equal(doc.querySelector("#subjects em"),null);
  assert.equal(doc.querySelectorAll("[data-req]").length,2);
  doc.querySelector("[data-req]").click();
  await setImmediate();
  doc.querySelector("#reference").value="TEST";
  doc.querySelector("#noExpiry").click();
  doc.querySelector("#checked").click();
  doc.querySelector("#reviewEvidence button[type=submit]").click();
  await setImmediate();
  assert.equal(f.writes.length,1);
  assert.equal(posts.at(-1).type,"TRANSPORT_COMPLIANCE_REFRESH");
  assert.match(doc.querySelector("#feedback").textContent,/Verification saved/);
  assert.match(doc.querySelector("#requirements").textContent,/Verified/);
  assert.equal(doc.querySelector("#dispatchState").textContent,"Review required");
});
