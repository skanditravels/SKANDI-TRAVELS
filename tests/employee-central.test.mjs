import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../src/backend/SKANDI_CORE/employeeCentral.js',import.meta.url),'utf8');
const uid=i=>'00000000-0000-4000-9000-'+String(i).padStart(12,'0');
const today='2026-12-30';
function fixture(){
  const staff=Array.from({length:6},(_,i)=>({id:uid(i),sk_id:'AA000'+i,display_name:'Test '+i,active:true,
    company_code:i===5?'ELSEWHERE':'TEST',manager_agent_user_id:i===0?uid(1):null}));
  const grants=new Set([2,3,4]);
  const session=i=>({authorized:true,profile:{agentUserId:uid(i),skId:staff[i].sk_id},canManage:i===1,
    apps:[{id:'docunet-viewer'},{id:'myroster'}],manage:grants.has(i),read:grants.has(i)});
  const lines=[{agent_user_id:uid(0),manager_agent_user_id:uid(1),active:true,company_code:'TEST',base_code:'ARN'}];
  const records=[],calls=[];
  let viewer=0,seq=0,eligible=true;
  class SkandiError extends Error{constructor(code,message){super(message);this.code=code;}}
  const restRequest=async ({table,method='GET',query={},body})=>{
    const rows={agent_users:staff,org_employee_assignments:lines,employee_central_work:records,
      employee_certifications:[],org_job_roles:[{title:'Test',role_id:'DEMO',active:true}]}[table];
    assert(rows,table);
    if(method==='POST'){
      assert.equal(table,'employee_central_work');
      const row={...body,id:uid(100+records.length),revision:1};
      records.push(row);return [structuredClone(row)];
    }
    const result=rows.filter(row=>Object.entries(query).every(([k,v])=>!String(v).startsWith('eq.')||String(row[k])===v.slice(3)))
      .filter(row=>!String(query.state).startsWith('in.')||query.state.slice(4,-1).split(',').includes(row.state));
    if(method==='PATCH')result.forEach(row=>Object.assign(row,body));
    return structuredClone(result);
  };
  const context={restRequest,SkandiError,requireStaffPortalSessionCore:async()=>session(viewer),
    documentStaffProfileCore:async sk=>session(staff.findIndex(p=>p.sk_id===sk)),
    text:(v,n)=>String(v??'').trim().slice(0,n),isoDateOnly:v=>v?new Date(v).toISOString().slice(0,10):today,
    employeeCentralGrants:s=>({manage:s.manage,read:s.read}),
    employeeCentralPlanCore:async p=>({previousId:uid(50),roleId:p.roleId,baseCode:p.baseCode,managerId:p.managerId,
      jobTitle:eligible?'Guide':'Changed',before:{jobTitle:'Host'}}),
    rpcRequest:async r=>{calls.push(r);return {ok:true,state:'APPLIED'};},
    getDocuNetViewerBootstrapCore:async()=>({documents:[{code:'A',revision:'2',revisionId:'r2',privateUrl:'not-for-clients'}]}),
    getMyRosterBootstrapCore:async()=>({requests:[],timeOffBalances:[],hoursLast30Days:27,internal:'secret'}),
    requestTimeOffCore:async input=>{calls.push(input);return {ok:true,recordId:'r1'};}};
  vm.runInNewContext(source.replace(/^import .*;$/gm,'').replaceAll('export ','')+
    '\nthis.run=employeeCentralCore;this.schedule=runEmployeeCentralSchedule;',context);
  const run=context.run;
  return {staff,records,calls,grants,lines,run,schedule:context.schedule,login:i=>viewer=i,invalidate:()=>eligible=false,
    create:(kind,target,opts={})=>run({op:'CREATE',kind,skId:staff[target].sk_id,requestId:'request_'+(++seq),title:'Test',due:today,description:'Test request',...opts}),
    change:(action,opts={})=>run({op:'CHANGE',id:records[0].id,revision:records[0].revision,action,...opts}),
    items:async()=>(await run({op:'WORKSPACE'})).items};
}

test('manager authority expires with the assignment even when the cached staff row disagrees',async()=>{
  const f=fixture(); f.login(1);
  await f.create('GOAL',0);
  assert.equal((await f.items()).length,1);
  await assert.rejects(f.create('GOAL',2,{manage:true}));
  await assert.rejects(f.create('OFFBOARDING',0));
  f.login(0);
  await f.change('UPDATE',{progress:70});
  await f.change('SUBMIT',{note:'Done'});
  await assert.rejects(f.change('VERIFY',{note:'Self review'}));
  f.login(1);f.lines[0].manager_agent_user_id=null;
  assert.equal((await f.items()).length,0);
  await assert.rejects(f.change('VERIFY',{note:'Former manager'}));
  f.login(2);await f.change('VERIFY',{note:'Verified by HR'});
  assert.equal(f.records[0].state,'COMPLETED');
});

test('private feedback, compensation and succession stay scoped to the appropriate participants',async()=>{
  const f=fixture();
  await f.create('FEEDBACK',1);await assert.rejects(f.create('FEEDBACK',0));
  await assert.rejects(f.create('BENEFIT',1));
  f.login(2);
  assert.equal((await f.items()).length,0);
  await assert.rejects(f.create('COMPENSATION',5,{type:'Bonus',amount:100,currency:'SEK'}));
  await f.create('COMPENSATION',0,{type:'Bonus',amount:100,currency:'SEK'});
  await f.create('SUCCESSION',0,{roleId:'DEMO',readiness:'Ready now'});
  f.login(0);assert.equal((await f.items()).length,1);
  f.login(5);assert.equal((await f.items()).length,0);
});

test('independent approvals, delegation, revisions, return and confirmation require live permissions',async()=>{
  const f=fixture();
  await f.create('BENEFIT',0,{reviewer:'AA0002'});
  f.login(3);await assert.rejects(f.change('APPROVE'));
  f.login(2);await assert.rejects(f.change('DELEGATE',{reviewer:'AA0001'}));
  await f.change('DELEGATE',{reviewer:'AA0003'});
  await assert.rejects(f.change('APPROVE'));
  f.login(3);await f.change('SEND_BACK',{note:'Add date'});
  f.login(0);await f.change('RESUBMIT',{note:'Date supplied'});
  f.login(3);await assert.rejects(f.change('APPROVE',{revision:1}));
  await f.change('APPROVE');
  assert.equal(f.records[0].state,'APPROVED');
  await assert.rejects(f.change('CONFIRM'));
  await f.change('CONFIRM',{note:'Verified in benefits register'});
  assert.equal(f.records[0].state,'COMPLETED');
  assert.equal(f.records[0].history.length,6);
  assert.equal(f.calls.length,0);
});

test('assignment applies only after independent approval, with stale plans and revoked reviewers blocked',async()=>{
  for(const scenario of ['approved','stale','revoked']){
    const f=fixture(); f.login(2);
    await f.create('ASSIGNMENT',0,{roleId:'GUIDE',baseCode:'ARN',managerId:uid(1)});
    await assert.rejects(f.change('APPROVE'));
    f.login(3);await f.change('APPROVE');
    assert.equal(f.records[0].state,'SCHEDULED');
    assert.equal(f.calls.length,0);
    if(scenario==='stale')f.invalidate();
    if(scenario==='revoked')f.grants.delete(3);
    const result=await f.schedule();
    if(scenario==='approved'){
      assert.equal(result.applied,1);
      assert.equal(f.calls[0].functionName,'apply_employee_central_assignment');
      assert.equal(f.calls[0].body.p_revision,2);
    }else{
      assert.equal(result.blocked,1);assert.equal(f.calls.length,0);
      assert.equal(f.records[0].state,'BLOCKED');
    }
  }
});

test('DocuNet and MyRoster use their own grants and do not expose provider data',async()=>{
  const f=fixture();
  const docs=await f.run({op:'DOCUMENTS'});
  assert.equal(docs.documents[0].privateUrl,undefined);
  await assert.rejects(f.create('GOAL',0,{revisionId:'unavailable'}));
  await f.create('GOAL',0,{revisionId:'r2'});
  assert.equal(f.records[0].history[0].reference.code,'A');
  const time=await f.run({op:'TIME'});
  assert.equal(time.internal,undefined);
  await f.run({op:'TIME_OFF',startDate:today,endDate:today,employeeId:'other'});
  assert.equal(f.calls[0].employeeId,undefined);
  await assert.rejects(f.create('GOAL',0,{due:'2027-02-30'}));
  f.staff[0].active=false;
  await assert.rejects(f.run({op:'WORKSPACE'}));
});
