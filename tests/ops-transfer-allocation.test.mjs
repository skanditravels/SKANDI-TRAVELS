import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=read('src/backend/SKANDI_CORE/reservations.js');
const ops=read('src/backend/SKANDI_CORE/opsControl.js');
const ui=read('altea-embeds/altea-reservations/skandi-altea-reservations.part-03.js');
const fleet=read('altea-embeds/ops-control/skandi-ops-control.js');
const sql=read('supabase/staging/ops_transfer_allocations.sql');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const c={id:id(1),booking_id:id(2),component_type:'TRANSFER',supplier:'SKANDI',status:'CONFIRMED',quantity:2,payload:{source:'INVENTORY_CONTROL_V9_12',datedInventoryId:id(3),serviceDate:'2027-03-20'}};
const b={id:id(2),status:'confirmed'};
const pax=[{id:id(4),booking_id:b.id,payload:{}},{id:id(5),booking_id:b.id,payload:{}},{id:id(6),booking_id:b.id,payload:{}}];
const a={component_id:c.id,service_id:id(7),booking_id:b.id,dated_inventory_id:id(3),quantity:2,passenger_ids:[id(4),id(6)]};
const v={id:id(8),display_name:'Actual coach',registration:'ABC 123',seat_capacity:50};
const s={id:id(7),route_id:id(3),status:'SCHEDULED',start_time:'2027-03-20T10:00:00Z',payload:{kind:'BUS',operatorType:'OWN',vehicleId:v.id,label:'Transfer 01',passengerCount:2}};
const clean=(x,n=500)=>String(x??'').trim().slice(0,n);
const upper=(x,n)=>clean(x,n).toUpperCase();
const obj=x=>x&&typeof x==='object'?x:{};
const arr=x=>Array.isArray(x)?x:[];
const code=core.slice(core.indexOf('function opsManagedTransfer('),core.indexOf('export async function getTransferDcsBootstrapCore('));
const api=new Function('upper','clean','obj','arr','passengerView',code+';return {opsManagedTransfer,projectOpsTransferDeparture};')(upper,clean,obj,arr,x=>({id:x.id}));
const projection=(allocation=a,service=s,vehicle=v,available=true)=>({available,allocations:new Map(allocation?[[c.id,allocation]]:[]),services:new Map(service?[[service.id,service]]:[]),vehicles:new Map(vehicle?[[vehicle.id,vehicle]]:[])});
test('OPS DCS only returns explicitly allocated passenger identities',()=>{
 const d=api.projectOpsTransferDeparture(c,b,pax,projection());
 assert.equal(d.opsAllocationStatus,'PUBLISHED');assert.equal(d.capacity,50);assert.equal(d.vehicle,'Actual coach');
 assert.equal(d.booked,2);assert.deepEqual(d.passengers.map(x=>x.id),[id(4),id(6)]);assert.equal(d.opsServiceId,id(7));
});
test('draft, unavailable, inconsistent and cancelled allocations never expose a published manifest',()=>{
 for(const [p,state] of [[projection(a,{...s,status:'DRAFT'}),'PLANNED'],[projection(null),'UNALLOCATED'],[projection(a,s,v,false),'UNAVAILABLE'],[projection({...a,passenger_ids:[id(4),id(99)]}),'REVIEW'],[projection(a,{...s,status:'CANCELLED'}),'REVIEW']]){
   const d=api.projectOpsTransferDeparture(c,b,pax,p);assert.equal(d.opsAllocationStatus,state);assert.equal(d.passengers.length,0);assert.equal(d.booked,0);
 }
 assert.equal(api.projectOpsTransferDeparture(c,{...b,status:'cancelled'},pax,projection()).opsAllocationStatus,'REVIEW');
});
test('OPS write action passes authenticated actor and exact passenger IDs to one RPC',async()=>{
 const src=ops.slice(ops.indexOf('async function allocateTransportDemand('),ops.indexOf('async function saveTransportServiceV2('));
 const calls=[];
 const allocate=new Function('obj','transportActor','clean','arr','TRANSPORT_ID','transportError','transportRpc',src+';return allocateTransportDemand;')(obj,()=> 'STAFF1',clean,arr,/^[0-9a-f-]{36}$/,code=>Error(code),async(name,data)=>{calls.push({name,data});return{ok:true}});
 const input={serviceId:s.id,componentId:c.id,expectedUpdatedAt:'2027-03-19T10:00:00Z',passengerIds:[id(4),id(6)],actor:'SPOOF'};
 await allocate({},input);assert.equal(calls[0].name,'ops_transport_allocate_transfer');assert.equal(calls[0].data.actor,'STAFF1');assert.deepEqual(calls[0].data.passengerIds,input.passengerIds);
 await assert.rejects(()=>allocate({},{...input,passengerIds:[id(4),id(4)]}),/PASSENGERS_INVALID/);assert.equal(calls.length,1);
});
test('DCS and fleet controls cannot fall back to unrelated PNR travelers or coach-wide dispatch',()=>{
 assert.match(ui,/if\(dep\.opsManaged\)return raw\.opsAllocationManaged===true/);
 assert.match(ui,/Coach-level control required/);assert.match(ui,/if\(dep\.opsManaged\)return renderOpsTransferCheckoff\(dep\)/);
 assert.match(core,/functionName:"ops_transfer_checkoff"/);assert.match(core,/TRANSFER_PASSENGER_COMPONENT_MISMATCH/);
 assert.match(fleet,/data-fleet-allocate/);assert.match(fleet,/data-fleet-release/);assert.match(fleet,/ALLOCATE_TRANSPORT_DEMAND/);
 assert.match(sql,/enable row level security/i);assert.match(sql,/security invoker/i);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/OPS_TRANSPORT_CAPACITY_EXCEEDED/);assert.match(sql,/OPS_TRANSPORT_ALLOCATION_RELEASE_FIRST/);
 assert.doesNotMatch(sql,/update public\.altea_booking_components set|update public\.inventory_dated_inventory set/i);
});
