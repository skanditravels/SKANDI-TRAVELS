import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,randomUUID,timingSafeEqual} from "node:crypto";
import * as validation from "../src/backend/SKANDI_CORE/platformValidation.js";

// Run the real service functions with isolated persistence and fake providers.
// SQL transaction behavior is separately exercised in recruiting_smoke.sql.
const load=(name,bindings,keys,setup="")=>{
  const code=readFileSync(new URL("../src/backend/SKANDI_CORE/"+name+".js",import.meta.url),"utf8")
    .replace(/^import\s+[\s\S]*?;\s*$/gm,"").replace(/^export /gm,"");
  return Function(...Object.keys(bindings),code+"\n"+setup+"\nreturn {"+keys+"};")(...Object.values(bindings));
};
const {SkandiError}=load("platformErrors",validation,"SkandiError");
const helpers=load("recruitingWorkflow",{SkandiError},"vacancyStatus,vacancyChange,interviewChange,planGates");
const at=n=>new Date(Date.now()+86400000*n).toISOString();
const person=randomUUID(),mgr=randomUUID(),reviewer=randomUUID(),member=randomUUID(),staffRole=randomUUID(),jobRole=randomUUID();
const input={title:"Airport host",headcount:"2",department:"Airport",location:"Stockholm",employmentType:"Seasonal",salaryRange:"SEK 30,000",budget:"TEST",terms:"Summer",
  role:"HOST",base:"ARN",manager:mgr,deadline:at(8).slice(0,10),DGR:"on",description:"Welcome travellers",svTitle:"Flygplatsvärd",svDescription:"Välkomna resenärer"};
const email="alex@example.invalid";
const hash=x=>createHash("sha256").update(x).digest("hex");

function fixture(){
  let actor=person,scheduled=0,provisioned=0;
  const changes=[], grants=[],access={SKANDI_STAFF:staffRole,HOST:jobRole};
  const tables={
    career_candidate_profiles:[{id:person,email,email_verified_at:at(-1)}],
    career_applicant_sessions:[{entity_id:hash("verified"),active:true,status:"ACTIVE",member_id:email,payload:{expiresAt:at(2),candidateProfileId:person}}],
    org_job_roles:[{role_id:"HOST",active:true}],org_bases:[{code:"ARN",country_code:"SE",active:true}],
    org_role_base_rules:[{role_id:"HOST",base_code:"ARN",active:true}],hr_country_rules:[{active:true,country_code:"SE",employment_enabled:true}],
    hr_base_jurisdictions:[{base_code:"ARN",active:true,country_code:"SE",payroll_region:"SE"}],
    hr_role_requirements:[{role_id:"HOST",active:true,required_documents:["Test badge"]}],
    agent_users:[{id:mgr,active:true,employment_status:"ACTIVE"}],org_access_roles:[{active:true,access_role_code:"HOST",preset_id:"P",restricted:false}]
  };
  const restRequest=async ({table,method="GET",query={},body})=>{
    const rows=tables[table]??=[];
    if(method==="POST"){
      const inserted=[];
      for(const entry of Array.isArray(body)?body:[body]){
        if(query.on_conflict&&rows.some(x=>x[query.on_conflict]===entry[query.on_conflict]))continue;
        const row={id:randomUUID(),...structuredClone(entry)};
        rows.push(row);inserted.push(row);
      }
      return structuredClone(inserted);
    }
    const found=rows.filter(row=>Object.entries(query).every(([k,v])=>{
      if(k==="or"&&table==="agent_users")return row.id!==mgr;
      if(typeof v!=="string")return true;
      if(v.startsWith("eq."))return String(row[k])===v.slice(3);
      if(v.startsWith("neq."))return String(row[k])!==v.slice(4);
      if(v.startsWith("in.("))return v.slice(4,-1).split(",").includes(String(row[k]));
      return true;
    }));
    if(method==="PATCH")for(const row of found)Object.assign(row,structuredClone(body));
    return structuredClone(found);
  };
  const base={...validation,...helpers,SkandiError,restRequest,randomUUID,createHash,timingSafeEqual,Buffer,
    auth:{elevate:fn=>fn},members:{getMember:async id=>({member:{_id:id,loginEmail:email,status:"APPROVED"}})},memberAuthentication:{},
    secrets:{getSecretValue:async key=>({value:key==="SKANDI_WIX_STAFF_ROLE_IDS"?JSON.stringify(access):staffRole})},
    customTrigger:{runTrigger:async ({payload})=>changes.push(payload)},
    authorization:{assignRole:async role=>grants.push(role),removeRole:async()=>{}},
    requireStaffPortalSessionCore:async()=>({isHr:true,profile:{id:actor}}),
    storageGetObjectInfo:async()=>({size:77}),notifyApplicationRecorded:async()=>{},
    rpcRequest:async({functionName,body})=>{
      assert.equal(functionName,"issue_career_offer");
      const row=tables.career_applicant_accounts[0];
      assert.equal(body.p_expected_updated_at,row.updated_at);
      assert(!body.p_body_html.includes("changed by approver"));
      const id=randomUUID(),doc=randomUUID();row.status="offer";
      row.payload.recruitingOffer={documentId:doc,packetId:id,acceptanceDeadline:body.p_deadline,startDate:body.p_start_date,offerDetails:body.p_offer_details};
      tables.career_document_packets=[{candidate_id:row.id,packet_id:id,status:"CREATED"}];
      tables.career_documents=[{candidate_id:row.id,document_id:doc,verification_status:"REQUESTED"}];
      return {ok:true,packetId:id,documentId:doc};
    },
    provision:async data=>{
      provisioned++;
      // The UUID prefix also looks like a staff ID. Never truncate it to CD9876.
      const emp={id:"cd9876ab-1000-4000-8000-000000000001",sk_id:"AB1234",wix_member_id:member,active:true,authorized:true,portal_access:true,employment_status:"ONBOARDING",
        corporate_email_address:data.corporateEmail,payload:{successFactors:{wixLoginEmail:email,recruitingApplicantId:data.recruitingApplicantId}}};
      tables.agent_users.push(emp);
      return {wixMember:{member:{id:member}},employee:{id:emp.id,skId:emp.sk_id}};
    },
    dispatch:async()=>{scheduled++;return {state:"accepted",contactLinked:true};}
  };
  const notices=load("recruitingNotices",base,"recruitingNotice,recruitingReadiness,runRecruitingSchedule");
  const hr=load("orgStructure",{...base,...notices},[
    "saveRecruitingPositionCore","publishRecruitingPositionCore","saveRecruitingInterviewCore","issueRecruitingOfferCore","updateRecruitingCandidateStageCore",
    "safeRecruitingCandidate","prepareRecruitingOnboardingCore","saveRecruitingOnboardingTaskCore","completeRecruitingOnboardingCore"
  ].join(","),"createEmployeeCore=provision; dispatchRecruitingHireAutomation=dispatch;");
  const portal=load("careers",Object.fromEntries(Object.entries(base).filter(([k])=>!(k in validation))),"publicPosition,submitCareerApplicationCore,getApplicantPortalDataCore,respondToInterviewCore");
  return {hr,portal,tables,notices,as:id=>actor=id,changes,grants,counts:()=>[scheduled,provisioned]};
}

test("approval binds to one saved revision, cannot self-approve, and respects the public window",async()=>{
  const {hr,as,portal}=fixture();
  const {position:j}=await hr.saveRecruitingPositionCore({...input,action:"SUBMIT",publishAt:at(2)});
  const item={id:j.id,revision:j.updated_at,title:"unsaved edit"};
  await assert.rejects(hr.publishRecruitingPositionCore({item}),/different HR/);
  as(reviewer);
  await assert.rejects(hr.publishRecruitingPositionCore({item:{...item,revision:"stale"}}),/changed/);
  const {position}=await hr.publishRecruitingPositionCore({item});
  assert.equal(position.title,input.title);
  assert.equal(portal.publicPosition(position),null);
  assert.equal(helpers.vacancyStatus(position,Date.parse(at(3))),"PUBLISHED");
  assert.equal(helpers.vacancyStatus(position,Date.parse(at(10))),"CLOSED");
  await assert.rejects(hr.saveRecruitingPositionCore({...input,base:"XXX",action:"SUBMIT"}),/role eligibility/);
});

test("vacancy → verified CV → reschedule → assessment → approved offer → signed hire → evidence → one access release",async()=>{
  const {hr,as,portal,tables:t,grants,changes,counts,notices}=fixture();
  const {position:j}=await hr.saveRecruitingPositionCore({...input,action:"SUBMIT"});
  as(reviewer);
  const {position:job}=await hr.publishRecruitingPositionCore({item:{id:j.id,revision:j.updated_at}});
  const pub=portal.publicPosition(job,"SV");assert.equal(pub.title,input.svTitle);
  assert.equal(pub.budget,undefined);assert.equal(pub.requisition,undefined);
  t.career_application_files=[{active:true,id:randomUUID(),entity_id:"FILE",title:"resume.pdf",status:"UPLOAD_PENDING",payload:{
    kind:"CV",sizeBytes:77,bucket:"skandi-private-assets",storagePath:"test",emailHash:hash(email),positionId:job.position_id,candidateProfileId:person,expiresAt:at(1)}}];
  const sessionToken="verified";
  await portal.submitCareerApplicationCore({sessionToken,email,firstName:"Alex",lastName:"Example",phone:"55555555",consent:true,talentPool:true,positionId:job.position_id,uploads:[{uploadId:"FILE",kind:"CV"}]});
  const c=t.career_applicant_accounts[0],candidateId=c.id;
  assert(c.payload.talentPoolConsentAt);
  const meeting={candidateId,panel:"Private panel",place:"Terminal 5",scheduledAt:at(1),notes:"Confidential assessment"};
  const {interview:i}=await hr.saveRecruitingInterviewCore(meeting);
  const data=await portal.getApplicantPortalDataCore({sessionToken});
  const invitation=data.applications[0].interviews[0];
  assert.equal(invitation.place,meeting.place);assert(!JSON.stringify(data).includes(meeting.notes));
  assert(!JSON.stringify(data).includes(meeting.panel));
  await portal.respondToInterviewCore({sessionToken,...invitation,status:"RESCHEDULE",availability:"Monday, 15:00 UTC"});
  const row=t.career_interviews[0];assert.equal(row.payload.notes,meeting.notes);assert.equal(row.payload.response.status,"RESCHEDULE");
  await assert.rejects(hr.saveRecruitingInterviewCore({...meeting,id:i.id,revision:"stale"}),/changed/);
  await hr.saveRecruitingInterviewCore({...meeting,id:i.id,revision:row.updated_at,scheduledAt:at(2)});
  assert.equal(row.payload.response,null);
  await portal.respondToInterviewCore({sessionToken,id:i.id,revision:row.updated_at,status:"CONFIRMED"});
  assert.equal(row.payload.response.status,"CONFIRMED");
  await hr.saveRecruitingInterviewCore({...meeting,id:i.id,revision:row.updated_at,scheduledAt:row.scheduled_at,status:"COMPLETED",experience:4,communication:5,roleFit:4});
  assert.equal(row.payload.scorecard.roleFit,4);
  assert.equal(changes.length,2);
  await notices.recruitingNotice(c,"INTERVIEW",i.id+"-"+Date.parse(i.updated_at));assert.equal(changes.length,2);
  const terms="Alex Example. Monthly salary SEK 30,000. Full employment details and agreed responsibilities at Stockholm Airport are attached.";
  await hr.issueRecruitingOfferCore({action:"SUBMIT",candidateId,revision:c.updated_at,approved:true,approvedOfferText:terms,pay:"SEK 30,000",acceptanceDeadline:at(3).slice(0,10),startDate:at(7).slice(0,10)});
  assert.equal(hr.safeRecruitingCandidate(c).payload.offerReview,undefined);
  const approval={candidateId,revision:c.updated_at,action:"APPROVE",approved:true,approvedOfferText:"changed by approver"};
  await assert.rejects(hr.issueRecruitingOfferCore(approval),/second HR/);
  as(person);
  await hr.issueRecruitingOfferCore(approval);
  const hire=()=>hr.updateRecruitingCandidateStageCore({id:c.id,status:"hired"});
  await assert.rejects(hire(),/acceptance/);
  const offer=c.payload.recruitingOffer;
  t.career_document_packets[0].status="COMPLETED";t.career_documents[0].verification_status="NOT_APPROVED";
  await assert.rejects(hire(),/acceptance/);assert.deepEqual(counts(),[0,0]);
  t.career_documents[0].verification_status="ACKNOWLEDGED";
  t.document_acknowledgements=[{entity_id:offer.documentId,status:"ACKNOWLEDGED",active:true,member_id:email,file_url:"storage://test",
    payload:{domain:"CAREERS",packetId:offer.packetId,candidateId,electronicConsent:true,executedAt:at(0)}}];
  assert.equal((await hire()).onboardingPlanPending,false);
  assert.deepEqual(counts(),[1,1]);
  const finish=()=>hr.completeRecruitingOnboardingCore({candidateId,skId:"AB1234"});
  await assert.rejects(finish(),{code:"HR_ONBOARDING_TASKS_INCOMPLETE"});assert.equal(grants.length,0);
  const tasks=t.career_onboarding_tasks;
  assert(tasks.some(x=>x.payload.gate==="PAYROLL"));assert(tasks.some(x=>x.payload.gate==="DGR"));assert(!tasks.some(x=>x.payload.gate==="SRA"));
  const length=tasks.length;
  await hr.prepareRecruitingOnboardingCore({candidateId});assert.equal(tasks.length,length);
  await assert.rejects(hr.saveRecruitingOnboardingTaskCore({id:tasks[0].id,status:"COMPLETE"}),/review reference/);
  for(const task of tasks)await hr.saveRecruitingOnboardingTaskCore({id:task.id,status:"COMPLETE",notes:"TEST evidence"});
  await assert.rejects(finish(),/role, base/);
  t.org_employee_assignments=[{id:randomUUID(),agent_user_id:c.payload.staffOnboarding.agentUserId,role_id:"HOST",base_code:"ARN",manager_agent_user_id:mgr,access_role:"HOST",permission_preset_id:"P",active:true}];
  assert((await finish()).ok);assert((await finish()).alreadyComplete);assert.deepEqual(grants,[staffRole,jobRole]);
});

test("another profile cannot reply, and repeated reminder sweeps don't send another invitation",async()=>{
  const {portal,tables:t,changes,notices}=fixture();
  const id=randomUUID(),other=randomUUID(),user=randomUUID(),now=at(0);
  t.career_applicant_accounts=[{id:other,email,candidate_profile_id:user,status:"INTERVIEW"}];
  t.career_interviews=[{id,candidate_id:other,updated_at:now,scheduled_at:at(0.45),status:"SCHEDULED",payload:{invitation:at(-1),notes:"restricted"}}];
  await assert.rejects(portal.respondToInterviewCore({id,sessionToken:"verified",status:"CONFIRMED",revision:now}),{code:"INTERVIEW_UNAVAILABLE"});
  await notices.runRecruitingSchedule();
  await notices.runRecruitingSchedule();
  assert.equal(changes.length,1);assert.equal(changes[0].eventType,"REMINDER");
  assert(!JSON.stringify(changes).includes("restricted"));
});

test("ambiguous delivery is held and missing settings never report email success",async()=>{
  for(const configured of [true,false]){
    const messages=[];
    let calls=0;
    const {recruitingNotice}=load("recruitingNotices",{
      auth:{elevate:f=>f},customTrigger:{runTrigger:async()=>{calls++;throw Error("timeout");}},
      secrets:{getSecretValue:async()=>({value:configured?randomUUID():""})},
      restRequest:async({method,body})=>{
        if(method==="PATCH"){Object.assign(messages[0],body);return messages;}
        if(messages.length)return [];
        messages.push({id:randomUUID(),...body});return messages;
      }
    },"recruitingNotice");
    const c={id:randomUUID(),candidate_profile_id:person,email};
    const outcome=await recruitingNotice(c,"REJECTED",c.id);
    assert.equal(outcome,configured?"unconfirmed":"portal_only");
    assert.equal(await recruitingNotice(c,"REJECTED",c.id),"already_recorded");
    assert.equal(calls,configured?1:0);assert.equal(messages[0].payload.delivery,outcome);
  }
});
