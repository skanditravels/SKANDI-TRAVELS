import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {compilePage} from '../scripts/lib/compile.mjs';
import * as definitions from '../src/backend/SKANDI_CORE/rosterAssignments.js';
import * as readiness from '../src/backend/SKANDI_CORE/opsTransportReadiness.js';

const {JSDOM}=createRequire(new URL('../scripts/package.json',import.meta.url))('jsdom');
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const manifest=JSON.parse(await read('dist/manifest.json'));
const page=manifest.pages.find(p=>p.key==='opsControl');
const markup=await compilePage(fileURLToPath(new URL('..',import.meta.url)),page);
const core=(await read('src/backend/SKANDI_CORE/opsControl.js')).replace(/^import .+;$/gm,'').replace(/^export /gm,'');
const id=n=>'00000000-0000-4000-a000-'+String(n).padStart(12,'0');
const today=new Date().toISOString().slice(0,10);
const day=(n=1)=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
const at=(hr,n=1)=>day(n)+'T'+String(hr).padStart(2,'0')+':00:00.000Z';
const rev=at(0,0);
const ops={permissionGroups:['occ'],profile:{skId:'AA0001'}};
const staff=[{agentId:'AA0001',base:'ARN',role:'Host',name:'A & B'},{agentId:'BB0002',base:'ARN',role:'Host',name:'B'},{agentId:'CC0003',base:'ARN',role:'Driver',name:'C'}];
const duty={source:'roster_shifts',id:id(2),updatedAt:rev,employeeId:'',role:'Host',label:'Arrival',startAt:at(10),endAt:at(13),type:'duty',status:'OPEN',editable:true};
const v=(n,capacity=48)=>({id:id(n),capacity,registration:'COACH '+n,baseCode:'ARN',serviceClass:'STANDARD',name:'Coach '+n,updatedAt:rev,status:'AVAILABLE',inspectionDue:'2099-05-01',insuranceDue:'2099-06-01'});
const bus={id:id(9),label:'Hotel transfer',baseCode:'ARN',version:2,updatedAt:rev,operatorType:'OWN',registration:'COACH 1',vehicleId:id(1),timeZone:'Europe/Stockholm',startAt:at(9),endAt:at(11),status:'DRAFT',staff:[],passengerCount:20};
function sample(){
  return {staff:[],windowStart:rev,planning:{start:rev,end:at(0,28),staff,complete:true,canEdit:true,duties:[duty],absences:[{employeeId:'AA0001',startAt:at(0),endAt:at(0,2)}]},
    transport:{available:true,canEdit:true,assignmentCoverageComplete:true,vehicles:[v(1),v(2,24),v(3,16),{...v(4),status:'MAINTENANCE'}],assignments:[bus],suppliers:[],staff:[]}};
}
function setup(t,data=sample()){
  const dom=new JSDOM(markup,{url:'https://example.test/ops',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,sent=[],errors=[];
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.addEventListener('error',e=>errors.push(e.error?.message));
  w.postMessage=message=>sent.push(message);
  t.after(()=>{w.close();assert.deepEqual(errors,[]);});
  const el=s=>w.document.querySelector(s);
  w.eval(el('script[data-skandi-part="ops-control"]').textContent);
  const send=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  send('OPS_BOOTSTRAP',data);
  const click=s=>{assert.ok(el(s),'missing '+s);el(s).click();};
  const action=a=>click(`:is(.ops-plan.active,dialog[open]) [data-plan="${a}"]`);
  const change=(s,value)=>{el(s).value=value;el(s).dispatchEvent(new w.Event('change',{bubbles:true}));};
  const tail=()=>{click('[data-system=tail]');change('#view-tail [data-filter=date]',day());};
  const writes=()=>sent.filter(r=>r.type==='OPS_ACTION');
  return {el,click,action,change,send,tail,writes,w};
}
test('one compiled workspace retains navigation, calendar proposals and a single guarded publish',t=>{
  const {click,el,action,writes,send}=setup(t);
  click('[data-system=rostering]');
  assert.ok(el('#view-rostering.active'));
  action('suggest');
  assert.match(el('.plan-result').textContent,/1 of 1/);
  assert.ok(el('[data-id$="BB0002"].proposed'));
  click('[data-system=tracking]');assert.ok(el('#view-tracking.active'));
  click('[data-system=rostering]');action('review');
  assert.equal(writes().length,0);action('publish');
  const [m]=writes();
  assert.equal(m.source,'SKANDI_OPS_CONTROL');
  assert.equal(m.payload.action,'PUBLISH_OPS_PLAN');
  assert.equal(m.payload.payload.mode,'ROSTER');
  assert.equal(m.payload.payload.changes[0].employeeId,'BB0002');
  assert.equal(m.payload.payload.changes[0].revision,rev);
  assert.equal(el('[data-plan=review]').disabled,true);
  send('OPS_ACTION_RESULT',{requestId:m.payload.requestId,ok:true,published:{mode:'ROSTER',count:1},bootstrap:sample()});
  assert.match(el('.plan-result').textContent,/Published 1 change/);
  assert.equal(el('.proposed'),null);
});
test('repeating duty previews validate the whole series and never insert markup',t=>{
  const {click,el,action,change,writes}=setup(t);
  click('[data-system=rostering]');action('new');
  change('#dutyEditor [name=label]','<img src=x onerror="throw Error()">');
  change('#dutyEditor [name=startAt]',at(9).slice(0,16));
  change('#dutyEditor [name=endAt]',at(11).slice(0,16));
  change('#dutyEditor [name=employeeId]','AA0001');
  change('#dutyEditor [name=occurrences]','3');
  click('#dutyEditor button[type=submit]');
  assert.match(el('#dutyIssue').textContent,/leave/i);
  assert.equal(el('.proposed'),null);
  change('#dutyEditor [name=employeeId]','CC0003');
  click('#dutyEditor button[type=submit]');
  assert.match(el('.plan-footer').textContent,/3 proposed/);assert.equal(el('.plan-calendar img'),null);
  assert.equal(writes().length,0);
  action('discard');action('clear');assert.equal(el('.proposed'),null);
});
test('a new source revision blocks publication without losing the proposed change',t=>{
  const {click,el,action,send,writes}=setup(t);
  click('[data-system=rostering]');action('suggest');
  const fresh=sample();fresh.planning.duties=[{...duty,updatedAt:at(7)}];
  send('OPS_BOOTSTRAP',fresh);action('review');
  assert.match(el('dialog').textContent,/Source changed/);
  assert.equal(el('[data-plan=publish]').disabled,true);assert.equal(writes().length,0);
});
test('tail planning ranks actual capacity, skips blocked vehicles and reconciles an unverified save',t=>{
  const {tail,el,action,writes,send}=setup(t);
  tail();action('suggest');action('review');
  assert.match(el('dialog').textContent,/COACH 1 → COACH 2/);
  assert.equal(writes().length,0);action('publish');
  const [m]=writes();
  assert.equal(m.payload.payload.mode,'TAIL');
  assert.deepEqual(JSON.parse(JSON.stringify(m.payload.payload.changes)),[{id:bus.id,vehicleId:id(2),revision:rev,vehicleRevision:rev}]);
  send('OPS_ACTION_RESULT',{requestId:m.payload.requestId,ok:true});
  assert.match(el('.plan-result').textContent,/unverified/);
  assert.match(el('#view-tail .plan-footer').textContent,/1 proposed/);
});
test('swap checks both directions and preserves the service source until reviewed',t=>{
  const data=sample();data.transport.assignments.push({...bus,id:id(8),vehicleId:id(2),registration:'COACH 2',label:'Service 2'});
  const {tail,action,el,writes}=setup(t,data);
  tail();action('swap');action('review');assert.match(el('dialog').textContent,/Publish 2 changes/);
  assert.equal(data.transport.assignments[0].vehicleId,id(1));assert.equal(writes().length,0);
});
test('read-only, incomplete data and supplier services cannot be reassigned',t=>{
  const data=sample();data.planning.canEdit=false;data.transport.assignmentCoverageComplete=false;
  const {click,tail,el,send}=setup(t,data);
  click('[data-system=rostering]');assert.equal(el('[data-plan=new]').disabled,true);
  tail();assert.equal(el('#view-tail [data-plan=suggest]').disabled,true);
  const next=sample();next.transport.assignments=[{...bus,operatorType:'THIRD_PARTY',vehicleId:''}];send('OPS_BOOTSTRAP',next);
  assert.equal(el('[data-plan=assign]'),null);
});
function server(session,rows={},rpcRequest=async()=>{}){
  const ctx=vm.createContext({...definitions,...readiness,requireStaffPortalSessionCore:async()=>session,
    restRequest:async({table})=>rows[table]||[],rpcRequest});
  vm.runInContext(core,ctx);return ctx;
}
test('planning includes non-tracking employees and shared assignments without leaking raw records',async()=>{
  const ctx=server(ops,{agent_users:[{id:id(1),sk_id:'AA0001',agent_id:'X',job_title:'Desk',email:'private@test'},{id:id(2),sk_id:'BB0002',job_title:'Supervisor'}],
    crew_assignments:[{id:id(4),employee_ref:id(1),start_at:at(9,19),end_at:at(11,19),updated_at:rev,payload:{secret:'private'}}],
    vacation_sick_leave_ledger:[{employee_id:'X',start_date:day(3),end_date:day(5),notes:'private'}]});
  const {planning}=await ctx.getOpsControlBootstrapCore({planningStart:today});
  assert.equal(planning.staff.length,2);assert.equal(planning.duties[0].employeeId,'AA0001');
  assert.equal(planning.absences[0].endAt,at(0,6));
  assert.doesNotMatch(JSON.stringify(planning),/private/);
});
test('publication guards reject viewer access, spoofed identity, duplicate targets and partial receipts',async()=>{
  const calls=[];
  const submit=(ctx,changes)=>ctx.handleOpsControlActionCore({type:'PUBLISH_OPS_PLAN',payload:{actor:'FORGED',mode:'TAIL',changes}});
  const projection={id:id(1),revision:rev,vehicleId:id(2),vehicleRevision:rev,passengerCount:9999,actor:'FORGED'};
  const rpc=async r=>{calls.push(r);return {mode:'TAIL',count:1,ids:[id(1)]};};
  await assert.rejects(submit(server({permissionGroups:['operations']},{},rpc),[projection]),/WRITE_DENIED/);
  await assert.rejects(submit(server(ops,{},rpc),[projection,projection]),/OPS_PLAN_INVALID/);
  assert.equal(calls.length,0);
  await submit(server(ops,{},rpc),[projection]);assert.equal(calls.length,1);
  assert.equal(calls[0].functionName,'ops_publish_plan_v1');
  assert.equal(calls[0].body.p_data.actor,'AA0001');assert.doesNotMatch(JSON.stringify(calls[0]),/FORGED|9999/);
  await assert.rejects(submit(server(ops,{},async()=>({count:1,mode:'TAIL',ids:[id(2)]})),[projection]),/OPS_PLAN_UNVERIFIED/);
});
test('plan procedure is server only, no dynamic SQL or disabled triggers',async()=>{
  const sql=await read('supabase/staging/ops_publish_plan.sql');
  assert.match(sql,/security invoker set search_path = ''/i);
  assert.match(sql,/revoke all on function .* from public,anon,authenticated/i);
  assert.match(sql,/grant execute on function .* to service_role/i);
  assert.doesNotMatch(sql,/disable trigger|security definer|execute format/i);
  assert.match(await read('src/backend/SKANDI_CORE/supabaseServer.js'),/"ops_publish_plan_v1"/);
});

test('new supervision period and an unavailable planner do not hide Tracking',t=>{
  const data=sample();
  const {el,click,send,change}=setup(t,data);
  click('[data-system=rostering]');change('[data-filter=span]','28');
  assert.equal(el('.plan-calendar').querySelectorAll('.cal-day').length,29);
  assert.ok(el('#syncState.ops-sync.ready'));
  send('OPS_BOOTSTRAP',{staff:[],transport:{available:false}});
  assert.match(el('.plan-note').textContent,/unavailable/);
  assert.ok(el('[data-plan=new]').disabled);
  click('[data-system=tracking]');assert.ok(el('#view-tracking.active'));
  assert.equal(el('[data-system=tracking]').getAttribute('aria-pressed'),'true');
});
test('vehicle availability includes the local finish date, other days and non-displayed services',t=>{
  const data=sample();
  const late={...bus,startAt:at(22),endAt:at(0,2)};
  data.transport.assignments=[late,{...late,id:id(21),vehicleId:id(2),startAt:at(23),endAt:at(2,2),baseCode:'OTHER'}];
  data.transport.vehicles=[v(1),v(2,24),{...v(3,25),inspectionDue:day(2)},{...v(4),serviceClass:'PREMIUM'},{...v(5),insuranceDue:''}];
  const {tail,el,change}=setup(t,data);
  tail();change('#view-tail [data-filter=base]','ARN');
  const inspector=el('.tail-inspector').textContent;
  assert.match(inspector,/expires today/);assert.match(inspector,/Overlaps/);
  assert.match(inspector,/Different vehicle class/);assert.match(inspector,/expiry not verified/);
  assert.ok(el('[data-id="'+id(3)+'"][data-plan=assign]').disabled);
});
test('a failed publication preserves the draft for reconciliation and escapes the message',t=>{
  const {click,action,send,writes,el}=setup(t);
  click('[data-system=rostering]');action('suggest');action('review');action('publish');
  send('OPS_ERROR',{requestId:writes()[0].payload.requestId,message:'<img src=bad> stale'});
  assert.match(el('.plan-result').textContent,/stale/);assert.equal(el('.plan-result img'),null);
  assert.ok(el('.proposed'));assert.equal(writes().length,1);
});
test('bridge strips fields that do not belong to the roster, handles missing RPC and refresh failure',async()=>{
  const submit=ctx=>ctx.handleOpsControlActionCore({type:'PUBLISH_OPS_PLAN',payload:{mode:'ROSTER',
    changes:[{...duty,employeeId:'AA0001',revision:rev,sourceTable:'agent_users',canManage:true,status:'CONFIRMED'}]}});
  const ctx=server(ops,{},async ({body})=>{
    const c=body.p_data.changes[0];
    assert.equal(c.status,undefined);assert.equal(c.sourceTable,undefined);assert.equal(c.canManage,undefined);
    assert.equal(c.employeeId,'AA0001');
    return {mode:'ROSTER',count:1,ids:[c.id]};
  });
  ctx.restRequest=async()=>{throw Error('refresh failure');};
  const receipt=await submit(ctx);
  assert.equal(receipt.refreshRequired,true);assert.equal(receipt.published.count,1);
  await assert.rejects(submit(server(ops,{},async()=>{throw Object.assign(Error('setup'),{supabase:{code:'PGRST202'}});})),/OPS_PLAN_SETUP/);
});
