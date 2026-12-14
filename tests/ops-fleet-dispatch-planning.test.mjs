import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const src=read('altea-embeds/ops-control/skandi-ops-control.js');
const core=read('src/backend/SKANDI_CORE/opsControl.js');
const html=read('altea-embeds/ops-control/skandi-ops-control.html');
const helpers=src.slice(src.indexOf('function fleetAvailability('),src.indexOf('function renderFleetDemand('));
const api=new Function('asArray',helpers+';return {fleetAvailability,fleetWindow,fleetLaneKey,fleetServiceIntervals,fleetConflicts,fleetLayout,fleetDelayScenario,fleetDemandCandidates};')(v=>Array.isArray(v)?v:[]);
const day='2027-03-20', at=t=>day+'T'+t+':00Z';
const v={id:'v1',status:'AVAILABLE',capacity:50,inspectionDue:'2027-04-01',insuranceDue:'2027-04-01'};
const a={id:'a',vehicleId:'v1',operatorType:'OWN',status:'SCHEDULED',startAt:at('10:00'),endAt:at('12:00'),staff:[{employeeId:'D1',role:'DRIVER',status:'SCHEDULED'}],passengerCount:40};
const b={...a,id:'b',startAt:at('12:00'),endAt:at('14:00')};
test('OPS-01 vehicle register distinguishes blocked, unknown and available',()=>{
 assert.equal(api.fleetAvailability(v,day,[]).state,'REGISTERED AVAILABLE');
 assert.equal(api.fleetAvailability({...v,inspectionDue:''},day,[]).state,'REVIEW');
 assert.equal(api.fleetAvailability({...v,inspectionDue:'2027-03-19'},day,[]).state,'BLOCKED');
 assert.equal(api.fleetAvailability({...v,status:'MAINTENANCE'},day,[]).state,'BLOCKED');
 assert.equal(api.fleetAvailability(v,day,[a],at('11:00'),at('13:00')).state,'BLOCKED');
 assert.equal(api.fleetAvailability(v,day,[a],at('12:00'),at('13:00')).state,'REGISTERED AVAILABLE');
});
test('OPS-02 timeline clips overnight blocks, stacks overlaps and keeps separate supplier resources',()=>{
 const w=api.fleetWindow(day);assert.equal(w.end-w.start,86400000);assert.equal(api.fleetWindow('2027-02-30'),null);
 const overnight={...a,id:'overnight',startAt:'2027-03-19T23:00:00Z',endAt:at('02:00')};
 const overlapping={...a,id:'other',startAt:at('11:00'),endAt:at('13:00')};
 const intervals=api.fleetServiceIntervals([a,b,overnight,overlapping,{...a,id:'cancel',status:'CANCELLED'}],w);
 const layout=api.fleetLayout(intervals,w);
 assert.equal(layout.blocks.length,4);assert.equal(layout.blocks[0].left,0);assert.ok(Math.abs(layout.blocks[0].width-100/12)<1e-8);assert.equal(layout.height,66);
 assert.notEqual(api.fleetLaneKey({...a,operatorType:'THIRD_PARTY',supplierId:'s',externalRegistration:'ABC'}),api.fleetLaneKey({...a,operatorType:'THIRD_PARTY',supplierId:'t',externalRegistration:'ABC'}));
 assert.notEqual(api.fleetLaneKey({...a,operatorType:'THIRD_PARTY',supplierId:'s'}),api.fleetLaneKey({...b,operatorType:'THIRD_PARTY',supplierId:'s'}));
});
test('delay scenario is isolated, detects staff overlap and does not shift another service',()=>{
 const rows=[a,b],snapshot=JSON.stringify(rows);
 assert.equal(api.fleetDelayScenario(a,0,rows).conflicts.length,0);
 assert.equal(api.fleetDelayScenario(a,30,rows).conflicts[0].id,'b');
 const other={...b,vehicleId:'v2'};assert.equal(api.fleetDelayScenario(a,30,[a,other]).conflicts[0].id,'b');
 assert.equal(api.fleetDelayScenario(a,-1,rows),null);assert.equal(JSON.stringify(rows),snapshot);
});
test('OPS-03 confirmed demand only includes actual transfer quantity and verified dates',()=>{
 const text=core.slice(core.indexOf('function transportDemandView('),core.indexOf('async function loadTransportDemand('));
 const view=new Function('obj','clean','upper',text+';return transportDemandView;')(v=>v||{},(v,n=500)=>String(v??'').slice(0,n),(v,n=500)=>String(v??'').slice(0,n).toUpperCase());
 const c={id:'c',component_type:'TRANSFER',status:'CONFIRMED',quantity:3,source_entity_id:'e',payload:{source:'INVENTORY_CONTROL_V9_12',serviceDate:day,datedInventoryId:'d',passengerCount:9}};
 const booking={booking_reference:'SKTEST',status:'CONFIRMED',customer_email:'private@example.test'};
 const d={id:'d',entity_id:'e',service_date:day,start_time:'10:00'};
 const r=view(c,booking,d);assert.equal(r.quantity,3);assert.equal(r.verifiedDatedInventory,true);assert.equal(r.bookingReference,'SKTEST');assert.doesNotMatch(JSON.stringify(r),/private@example/);
 assert.equal(view({...c,status:'DRAFT'},booking,d),null);
 assert.equal(view(c,{...booking,status:'cancelled'},d),null);
 assert.equal(view({...c,quantity:0},booking,d),null);
 assert.equal(view(c,booking,{...d,entity_id:'other'}).verifiedDatedInventory,false);
 assert.equal(api.fleetDemandCandidates(r,{...a,status:'DRAFT',bookingReference:'SKTEST'},v,40),true);
 assert.equal(api.fleetDemandCandidates(r,{...a,status:'DRAFT',bookingReference:'SKTEST'},v,48),false);
 assert.equal(api.fleetDemandCandidates(r,{...a,status:'SCHEDULED',bookingReference:'SKTEST'},v,0),false);
});
test('new controls are present; no alternate route or dispatch mutation added',()=>{
 for(const id of ['fleetPlanDate','fleetPlanBase','fleetPlanStatus','fleetPlanTimeline','fleetPlanInspector','fleetDemandPanel','fleetSimPreview','fleetSimClear'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(src,/SIMULATION ONLY/);assert.match(src,/coach allocation is not established/);
 assert.match(core,/component_type:"eq.TRANSFER",status:"eq.CONFIRMED"/);
 assert.match(core,/assignmentCoverageComplete:vehicleAssignments.length<MAX_ROWS/);
});
