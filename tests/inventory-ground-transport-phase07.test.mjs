import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {validateOperationalRuleDraft} from '../src/backend/SKANDI_CORE/inventoryRuleDraft.js';
import {inventoryDepartureInstant} from '../src/backend/SKANDI_CORE/inventorySales.js';
const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
function extract(s,name){const i=s.indexOf('function '+name+'('),j=s.indexOf('\n}',i);assert.ok(i>=0&&j>i);return s.slice(i,j+2)}
const helpers=vm.runInNewContext(['validateGroundTransportChanges','reconcileTransferPrices'].map(n=>extract(source,n)).join('\n')+'\n({validateGroundTransportChanges,reconcileTransferPrices})',{object:v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{},upper:v=>String(v??'').trim().toUpperCase(),clean:v=>String(v??'').trim()});
test('unchanged roundtrip and one-way prices are not silently overwritten',()=>{
 const old={priceBasis:'PER_PERSON_ROUNDTRIP',publicPrice:54,roundtripPublicPrice:54,oneWayPublicPrice:30,supplierCost:40,internalCostRoundtrip:40,internalCostOneWay:20};
 const unchanged=helpers.reconcileTransferPrices(old,old);
 assert.equal(unchanged.publicPrice,54);assert.equal(unchanged.supplierCost,40);
 const changed=helpers.reconcileTransferPrices({...old,roundtripPublicPrice:60},old);
 assert.equal(changed.publicPrice,60);assert.equal(changed.oneWayPublicPrice,30);
 const selected=helpers.reconcileTransferPrices({...old,priceBasis:'PER_PERSON_ONE_WAY'},old);
 assert.equal(selected.publicPrice,30);assert.equal(selected.supplierCost,20);
 assert.throws(()=>helpers.reconcileTransferPrices({...old,publicPrice:62,roundtripPublicPrice:60},old),/Conflicting/);
});
test('transport validates changed capacity, range, zone codes and accessibility',()=>{
 const validate=(details,operations={})=>helpers.validateGroundTransportChanges({entityType:'TRANSFER',details,operations});
 assert.throws(()=>validate({vehicleCapacity:0}),/vehicleCapacity/);
 assert.throws(()=>validate({publishedTimeMin:60,publishedTimeMax:30}),/cannot exceed/);
 assert.throws(()=>validate({zones:[{code:'A',name:'A'},{code:'a',name:'B'}]}),/unique/);
 assert.throws(()=>validate({accessibleVehicleGuaranteed:true}),/accessible vehicle/);
 assert.throws(()=>validate({}, {minimumHotelStops:9,maximumHotelStops:8}),/cannot exceed/);
 const old={details:{vehicleCapacity:'legacy',direction:'ROUNDTRIP'}};
 assert.doesNotThrow(()=>helpers.validateGroundTransportChanges({entityType:'TRANSFER',...old},old));
});
test('driver ages and vehicle specifications use bounded numeric fields',()=>{
 assert.throws(()=>helpers.validateGroundTransportChanges({entityType:'CAR_RENTAL',details:{minimumDriverAge:30,maximumDriverAge:25}}),/cannot exceed/);
 assert.throws(()=>helpers.validateGroundTransportChanges({entityType:'CAR_RENTAL',details:{seats:2.5}}),/seats/);
});
test('contracted bus proposal requires supplier driver details and mandatory host',()=>{
 const staffing={operation:'CONTRACTED_OPERATOR',driverRequirement:'SUPPLIER_MANAGED',hostRequirement:'REQUIRED',missingDriverAlertMinutes:240,missingHostAlertMinutes:120,hostAbsenceAcknowledgement:false};
 assert.doesNotThrow(()=>validateOperationalRuleDraft({staffing},'TRANSFER'));
 assert.throws(()=>validateOperationalRuleDraft({staffing:{...staffing,hostRequirement:'RECOMMENDED'}},'TRANSFER'),/Contracted buses/);
 assert.throws(()=>validateOperationalRuleDraft({staffing:{...staffing,missingDriverAlertMinutes:120}},'TRANSFER'),/Contracted buses/);
 assert.throws(()=>validateOperationalRuleDraft({staffing:{...staffing,hostAbsenceAcknowledgement:true}},'TRANSFER'),/Contracted buses/);
});
test('ground transport capacity staging preserves existing authority boundaries',()=>{
 assert.match(source,/authority\?\.entity_type==="CAR_RENTAL"&&!current/);
 assert.match(source,/Only a verified owned inbound one-way transfer can open dated capacity/);
 assert.match(source,/Transfer waitlists are not supported/);
 assert.match(source,/A departure already exists for this transfer, date and start time/);
 assert.match(source,/Open transfer inventory needs a valid local departure time/);
 assert.match(ui,/GROUND_TRANSPORT_SECTION_GROUPS/);
 assert.match(ui,/transferPricePair/);
 assert.match(ui,/Apply approved contracted bus policy/);
});

test('changing fare basis cannot silently reuse an unrelated fare',()=>{
 assert.throws(()=>helpers.reconcileTransferPrices({priceBasis:'PER_PERSON_ROUNDTRIP',publicPrice:30},{priceBasis:'PER_PERSON_ONE_WAY',publicPrice:30}),/Confirm the fare/);
});
test('owned and contracted staffing policy proposals preserve the approved thresholds',()=>{
 const own={operation:'SKANDI_OWN_BUS',driverRequirement:'REQUIRED',hostRequirement:'RECOMMENDED',missingDriverAlertMinutes:120,hostAbsenceAcknowledgement:true};
 const contracted={operation:'CONTRACTED_OPERATOR',driverRequirement:'SUPPLIER_MANAGED',hostRequirement:'REQUIRED',missingDriverAlertMinutes:240,missingHostAlertMinutes:120,hostAbsenceAcknowledgement:false};
 assert.doesNotThrow(()=>validateOperationalRuleDraft({staffing:own},'TRANSFER'));
 assert.throws(()=>validateOperationalRuleDraft({staffing:{...contracted,missingHostAlertMinutes:60}},'TRANSFER'),/Contracted buses/);
});
function datedHarness(authority,prior=null,duplicates=[]){
 const writes=[];
 const clean=(v,max=1000)=>String(v??'').trim().slice(0,max);
 const numberOrZero=(v,{integer=false,min=0}={})=>{const n=Number(v??0);return Number.isFinite(n)&&n>=min&&(!integer||Number.isInteger(n))?n:0};
 const ctx={object:v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{},clean,upper:(v,max)=>clean(v,max).toUpperCase(),numberOrZero,bool:(v,d)=>typeof v==='boolean'?v:d,isUuid:v=>!!v,qeq:v=>'eq.'+v,requireInventoryAccess:async()=>({}),select:async table=>table==='inventory_master_entities'?[authority]:prior?[prior]:[],selectAllPaged:async()=>duplicates,actorId:()=>null,normalizeDated:v=>v,audit:async()=>{},datedRevisionQuery:()=>({id:'eq.dated'}),datedIdentityChanged:()=>false,datedHasBookingHistory:async()=>false,inventoryDepartureInstant,restRequest:async ({body})=>{writes.push(body);return [{...body,id:'saved'}]}};
 const save=vm.runInNewContext('async '+extract(source,'saveDatedInventoryCore')+'\nsaveDatedInventoryCore',ctx);
 return {save,writes};
}
const authority={source:'SKANDI_OWN_TRANSFER_SERVICE',entity_type:'TRANSFER',details:{vehicleCapacity:50,direction:'INBOUND',timezone:'America/New_York'},commercial:{currency:'USD',priceBasis:'PER_PERSON_ONE_WAY'},operations:{ruleDraft:{staffing:{operation:'SKANDI_OWN_BUS'}}}};
const row={entityId:'transfer',inventoryType:'TRANSFER',serviceDate:'2027-01-20',startTime:'11:00',capacityTotal:40,currency:'USD',priceBasis:'PER_PERSON_ONE_WAY',publicPrice:30,stopSale:false};
test('new manual transfer inventory starts stopped and rejects unsupported stock',async()=>{
 let h=datedHarness(authority);
 const result=await h.save({row:{...row,payload:{proposalOrigin:{timezone:'UTC'}}}});
 assert.equal(result.item.stop_sale,true);assert.equal(result.item.status,'STOP_SALE');assert.equal(result.item.payload.proposalOrigin,undefined);
 h=datedHarness(authority);await assert.rejects(()=>h.save({row:{...row,capacityTotal:51}}),/vehicle passenger capacity/);assert.equal(h.writes.length,0);
 await assert.rejects(()=>h.save({row:{...row,waitlistLimit:1}}),/waitlists/);
 await assert.rejects(()=>h.save({row:{...row,overbookingLimit:1}}),/overbooking/);
 await assert.rejects(()=>h.save({row:{...row,currency:'EUR'}}),/settlement currency/);
 await assert.rejects(()=>h.save({row:{...row,serviceDate:'2027-02-30'}}),/valid transfer departure/);
 h=datedHarness(authority,null,[{id:'duplicate'}]);await assert.rejects(()=>h.save({row}),/already exists/);
 h=datedHarness({entity_type:'CAR_RENTAL',source:'DUFFEL'});await assert.rejects(()=>h.save({row}),/provider-owned/);assert.equal(h.writes.length,0);
});
test('only the existing flat inbound owned transfer contract can open saved stock',async()=>{
 const prior={id:'dated',entity_id:'transfer',service_date:row.serviceDate,start_time:row.startTime,capacity_total:40,held:0,sold:0,overbooking_limit:0,waitlist_limit:0};
 const opened={...row,id:'dated'};
 let h=datedHarness(authority,prior);assert.equal((await h.save({row:opened})).item.stop_sale,false);
 h=datedHarness({...authority,details:{...authority.details,direction:'ROUNDTRIP'}},prior);await assert.rejects(()=>h.save({row:opened}),/owned inbound one-way/);
 h=datedHarness(authority,prior);await assert.rejects(()=>h.save({row:{...opened,childPrice:15}}),/flat per-person/);
});
