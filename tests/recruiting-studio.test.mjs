import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {compilePage} from "../scripts/lib/compile.mjs";
const root=fileURLToPath(new URL("..",import.meta.url));
const {JSDOM}=createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
const {pages}=JSON.parse(fs.readFileSync(new URL("../dist/manifest.json",import.meta.url),"utf8"));
const compiled=await compilePage(root,pages.find(x=>x.key==="successFactors"));
function mount(t){
  const dom=new JSDOM(compiled,{url:"https://example.invalid/riaintra/home/success-factors",runScripts:"outside-only",pretendToBeVisual:true});
  t.after(()=>dom.window.close());
  const w=dom.window,messages=[];
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.postMessage=m=>messages.push(m);
  const code=w.document.querySelector('script[data-skandi-part="success-factors"]').textContent;
  const hook=`window.view=(job,view,action,id)=>{
    portalState.connected=true;portalState.profile={role:'HR Admin',successFactorsAccess:{manage:true,recruiting:true,manageRecruiting:true,fullHr:true}};
    currentUserRole="HR Admin";currentHrView="recruiting";currentRecruitingView=view;
    const candidate={id:"candidate",first_name:"Alex",last_name:"Lee",status:"interview",candidate_profile_id:"person",payload:{talentPoolConsentAt:"now"}};
    portalState.hr=normalizeHrData({authorized:true,recruiting:{candidates:[candidate],jobPostings:[job]}});
    hrSelectedCandidateId=candidate.id;
    if(action)handleAction(action,{dataset:{id}},{});document.getElementById("portal").innerHTML=renderHrRecruiting();
  }; initializePortal();`;
  w.eval(code.replace("    initializePortal();",hook));
  const job={id:"first",position_id:"HOST-1",title:"Host",salary_range:"SEK 30,000",employment_type:"Seasonal",status:"CLOSED",updated_at:"revision",payload:{status:"CLOSED"}};
  return {w,job,d:w.document,messages};
}
test("opening a saved vacancy preserves terms, New starts without an ID and posts only the new title",t=>{
  const {w,job,d,messages}=mount(t);
  w.view(job,"jobs","careers-open-job","first");
  const old=d.getElementById("careerJobForm").elements;
  assert.equal(old.salaryRange.value,job.salary_range);assert.equal(old.employmentType.value,"Seasonal");
  w.view(job,"jobs","careers-new-job");
  const form=d.getElementById("careerJobForm");
  assert.equal(form.elements.id.value,"");assert.equal(form.elements.title.value,"");
  form.elements.title.value="New host";
  form.querySelector('button[type="submit"]').click();
  const item=messages.find(m=>m.type==="CAREERS_SAVE_JOB_POSTING").payload.item;
  assert.equal(item.id,undefined);assert.equal(item.title,"New host");assert.equal(item.action,"SAVE");
});
test("pending requisitions are read only and approval passes the saved revision, not form text",t=>{
  const {w,job,d,messages}=mount(t);
  w.view({...job,status:"REVIEW",payload:{status:"REVIEW"}},"posting","careers-open-job","first");
  assert(d.querySelector("#careerJobForm fieldset").disabled);
  d.querySelector('[data-action="rf-approve"]').click();
  const msg=messages.find(m=>m.type==="CAREERS_PUBLISH_JOB_POSTING");
  assert.equal(msg.payload.item.revision,"revision");assert.equal(msg.payload.item.title,undefined);
});
test("worklist, talent pool, candidate, assessments and onboarding render in the compiled workspace",t=>{
  const {w,job,d}=mount(t);
  for(const view of ["dashboard","candidates","pool","candidate","interviews","onboarding","integrations","mailbox","offers"]){
    w.view(job,view);
    assert(d.querySelector("#portal .hr-panel"),view);
    if(view==="pool")assert.match(d.querySelector("#portal").textContent,/Alex Lee/);
    if(view==="interviews"){
      d.querySelector('[data-action="rf-interview"]').click();
      assert(d.querySelector('#careerInterviewForm [name="notes"]'));
    }
  }
});
