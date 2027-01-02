import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {parse}=require('acorn');
const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/orgStructure.js',import.meta.url),'utf8');
const nodes=parse(source,{ecmaVersion:'latest',sourceType:'module'}).body.map(x=>x.type==='ExportNamedDeclaration'?x.declaration:x);
const functionSource=name=>{const n=nodes.find(x=>x.type==='FunctionDeclaration'&&x.id.name===name);assert.ok(n,name);return source.slice(n.start,n.end)};
function harness(options={}) {
  let candidate={id:'candidate-1',applicant_id:'C-1',status:'dgr',first_name:'Ada',last_name:'Jones',email:'ada@example.test',wix_member_id:null,payload:{nested:{wixMemberId:'hidden'}}};
  let agent=options.agent || null,created=0,patches=0,lastCreate=null,automationRuns=0;
  class SkandiError extends Error {constructor(code,msg,opts){super(opts?.publicMessage||msg);this.code=code}}
  const c={SkandiError,Date, requireRecruiting:async()=>({profile:{id:'actor'}}),requireHr:async()=>{if(options.denyHr)throw new Error('HR_MANAGE_ACCESS_REQUIRED')},
    text:(v,n)=>String(v||'').trim().slice(0,n),upper:(v,n)=>String(v||'').trim().toUpperCase().slice(0,n),normalizeCorporateEmail:v=>{if(!/^.+@.+\..+$/.test(v))throw new Error('invalid email');return v.toLowerCase()},firstRow:a=>a?.[0]||null,
    select:async table=>table==='career_applicant_accounts'?[candidate]:agent?[agent]:[],
    findWixMemberByCorporateEmail:async email=>options.memberEmail===email?{id:options.memberId||'wix-1'}:agent&&(email==='ada@company.test'||email==='ada@example.test')?{id:'wix-new'}:null,
    memberSummary:item=>item,
    createEmployeeCore:async input=>{assert.equal(input.passwordEmailForNewMemberOnly,true);if(options.createFails)throw new Error('CREATE_FAILED');lastCreate=input;created++;agent={id:'agent-1',sk_id:'SK1234',corporate_email_address:input.corporateEmail,wix_member_id:'wix-new',payload:{successFactors:{recruitingApplicantId:input.recruitingApplicantId}}};return {employee:{id:'agent-1',skId:'SK1234'},wixMember:{member:{id:'wix-new'}}}},
    safeAgent:a=>({id:a.id,skId:a.sk_id}),provisionWixMemberForAgent:async()=>{throw new Error('unexpected recovery')},
    restRequest:async req=>{patches++;candidate={...candidate,...req.body};return [candidate]},recruitingAudit:async()=>{},
    portalObject:value=>value && typeof value==='object' && !Array.isArray(value)?value:{},
    normalizeHireOffer:input=>input||null,ensureHireOnboardingPlan:async()=>({ok:true}),dispatchRecruitingHireAutomation:async saved=>{assert.equal(saved.status,'hired');automationRuns++;if(options.automationFails)throw Error('timeout');return {state:'accepted',contactLinked:true}},
  };
  vm.createContext(c);vm.runInContext(functionSource('plannedCorporateEmail')+'\n'+functionSource('safeRecruitingCandidate')+'\n'+functionSource('updateRecruitingCandidateStageCore')+'\nthis.run=updateRecruitingCandidateStageCore;this.plan=plannedCorporateEmail',c);
  return {run:c.run,plan:c.plan,state:()=>({candidate,agent,created,patches,lastCreate,automationRuns}),candidate:()=>candidate};
}
test('Hired creates a staff account and stores the member ID only in the backend candidate record',async()=>{
  const h=harness();const result=await h.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42',staffEmail:'ada@company.test'});
  assert.equal(h.state().created,1);assert.equal(h.state().candidate.wix_member_id,'wix-new');assert.equal(result.candidate.wix_member_id,undefined);assert.equal(result.candidate.payload.nested.wixMemberId,undefined);assert.equal(result.employee.skId,'SK1234');
  await h.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42',staffEmail:'ada@company.test'});assert.equal(h.state().created,1);assert.equal(h.state().automationRuns,1);
});
test('Hired requires HR rights and a matching existing member account',async()=>{
  const denied=harness({denyHr:true});await assert.rejects(denied.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42',staffEmail:'ada@company.test'}),/HR_MANAGE/);assert.equal(denied.state().created,0);
  const existing=harness({memberEmail:'ada@example.test',memberId:'wix-existing'});await assert.rejects(existing.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42',staffEmail:'ada@company.test'}),/different email/);assert.equal(existing.state().created,0);
});
test('Hired plans the corporate email while using the candidate email for Wix sign-in',async()=>{
  const h=harness(); const result=await h.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42'});
  assert.equal(h.state().lastCreate.corporateEmail,'ada.jones@skanditravels.com');
  assert.equal(h.state().lastCreate.personalEmail,'ada@example.test');
  assert.equal(h.state().lastCreate.wixLoginEmail,'ada@example.test');
  assert.equal(result.candidate.payload.staffOnboarding.workspaceProvisioningStatus,'PLANNED');
  await h.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42'}); assert.equal(h.state().created,1);
});
test('corporate names normalize European characters and reject names that cannot be represented',()=>{
  const h=harness(); assert.equal(h.plan('Åsa','Østergård'),'asa.ostergard@skanditravels.com');
  assert.equal(h.plan('Émile','Müller'),'emile.muller@skanditravels.com');
  assert.throws(()=>h.plan('李','王'),e=>e.code==='HR_CORPORATE_EMAIL_NAME_INVALID');
});
test('a planned address already assigned to another employee does not create a new account',async()=>{
  const h=harness({agent:{id:'other',corporate_email_address:'ada.jones@skanditravels.com',payload:{successFactors:{recruitingApplicantId:'other'}}}});
  await assert.rejects(h.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42'}),/already assigned/);assert.equal(h.state().created,0);
});
test('a failed account creation never marks the candidate hired; ordinary stages do not create accounts',async()=>{
  const failed=harness({createFails:true});await assert.rejects(failed.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42',staffEmail:'ada@company.test'}),/CREATE_FAILED/);assert.equal(failed.state().candidate.status,'dgr');
  const normal=harness();await normal.run({id:'candidate-1',status:'interview'});assert.equal(normal.state().candidate.status,'interview');assert.equal(normal.state().created,0);
});
test('a failed automation acknowledgement does not undo a completed hire',async()=>{
  const h=harness({automationFails:true});const result=await h.run({id:'candidate-1',status:'hired',exceptionReference:'Approved manual hire HR-42'});
  assert.equal(h.state().candidate.status,'hired');assert.equal(result.hireAutomation.state,'unconfirmed');assert.equal(h.state().automationRuns,1);
});


test('a manual hire without an HR approval reference cannot create staff',async()=>{
  const h=harness();
  await assert.rejects(h.run({id:'candidate-1',status:'hired'}),e=>e.code==='HR_MANUAL_HIRE_EVIDENCE');
  assert.equal(h.state().created,0);
});
