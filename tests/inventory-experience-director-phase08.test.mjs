import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {composeOwnedTourDeparture} from '../src/backend/SKANDI_CORE/inventoryRuleDraft.js';
import {inventoryDepartureInstant} from '../src/backend/SKANDI_CORE/inventorySales.js';
const read=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const [source,ui,publicSource]=await Promise.all([read('src/backend/SKANDI_CORE/inventory.js'),read('altea-embeds/inventory-control/skandi-inventory-control.js'),read('src/backend/SKANDI_CORE/toursActivities.js')]);
function extract(s,name){const i=s.indexOf('function '+name+'('),j=s.indexOf('\n}',i);assert.ok(i>=0&&j>i,name);return s.slice(i,j+2)}
const clean=(v,max=1000)=>String(v??'').trim().slice(0,max);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const isUuid=v=>/^[0-9a-f-]{36}$/i.test(v);
const validate=vm.runInNewContext(extract(source,'validateExperienceChanges')+'\nvalidateExperienceChanges',{object,clean,isUuid});
test('experience stop sequence, duration and coordinates are validated',()=>{
 const base={entityType:'GUIDED_TOUR',details:{durationMinutes:120}};
 const stop={sequence:1,stopName:'Meeting point',durationMinutes:30};
 const validateStops=rows=>validate({...base,operations:{itinerary:rows}});
 assert.doesNotThrow(()=>validateStops([stop,{...stop,sequence:2,stopName:'Museum'}]));
 assert.throws(()=>validateStops([stop,stop]),/unique positive sequence/);
 assert.throws(()=>validateStops([{...stop,durationMinutes:121}]),/exceeds the experience duration/);
 assert.throws(()=>validateStops([{...stop,latitude:59}]),/pair of stop coordinates/);
 const legacy={...base,operations:{itinerary:[{stop:'legacy'}]}};
 assert.doesNotThrow(()=>validate(legacy,legacy));
});
test('experience participant limits and pickup options are coherent',()=>{
 assert.throws(()=>validate({entityType:'ACTIVITY',details:{minimumAge:18,maximumAge:12}}),/minimumAge cannot exceed/);
 assert.throws(()=>validate({entityType:'ACTIVITY',details:{hotelPickupAvailable:true,pickupAvailable:false}}),/requires pickup/);
 assert.throws(()=>validate({entityType:'GUIDED_TOUR',operations:{minimum:8,maximum:4}}),/minimum cannot exceed/);
 assert.throws(()=>validate({entityType:'GUIDED_TOUR',operations:{pickups:[{name:'Hotel',hotelId:'unresolved'}]}}),/pickup hotel/);
});
const owned={entity_type:'ACTIVITY',source:'SKANDI',status:'REVIEW',active:true,details:{timezone:'Europe/Stockholm'},commercial:{currency:'SEK',ruleDraft:{prices:[{code:'P1',market:'ALL',passenger:'ALL',currency:'SEK',basis:'PER_PERSON',sellingPrice:700,supplierCost:0}]}},operations:{minimum:2,maximum:16,ruleDraft:{schedules:[{code:'S1',weekdays:['MON'],localTime:'09:30',timezone:'Europe/Stockholm',maximumParticipants:16,minimumParticipants:2,bookingCutoffMinutes:120}]}}};
const choice={priceCode:'P1',scheduleCode:'S1'};
test('owned activities use the same saved proposal contract and start stopped',()=>{
 const row=composeOwnedTourDeparture(owned,'2027-01-04',choice);
 assert.equal(row.inventoryType,'ACTIVITY');assert.equal(row.publicPrice,700);assert.equal(row.capacityTotal,16);assert.equal(row.stopSale,true);
 assert.throws(()=>composeOwnedTourDeparture({...owned,source:'TIQETS'},'2027-01-04',choice),/SKANDI-owned/);
 assert.throws(()=>composeOwnedTourDeparture({...owned,operations:{...owned.operations,maximum:15}},'2027-01-04',choice),/product maximum/);
 assert.throws(()=>composeOwnedTourDeparture({...owned,commercial:{...owned.commercial,currency:'USD'}},'2027-01-04',choice),/settlement currency/);
});
function datedHarness(authority,prior=null,duplicates=[]){
 const writes=[];
 const numberOrZero=(v,{integer=false,min=0}={})=>{const n=Number(v??0);return Number.isFinite(n)&&n>=min&&(!integer||Number.isInteger(n))?n:0};
 const ctx={object,clean,upper:(v,max)=>clean(v,max).toUpperCase(),numberOrZero,bool:(v,d)=>typeof v==='boolean'?v:d,isUuid:v=>!!v,qeq:v=>'eq.'+v,requireInventoryAccess:async()=>({}),select:async table=>table==='inventory_master_entities'?[authority]:prior?[prior]:[],selectAllPaged:async()=>duplicates,actorId:()=>null,normalizeDated:v=>v,audit:async()=>{},datedRevisionQuery:()=>({id:'eq.dated'}),datedIdentityChanged:()=>false,datedHasBookingHistory:async()=>false,inventoryDepartureInstant,restRequest:async ({body})=>{writes.push(body);return [{...body,id:'saved'}]}};
 return {save:vm.runInNewContext('async '+extract(source,'saveDatedInventoryCore')+'\nsaveDatedInventoryCore',ctx),writes};
}
const authority={source:'SKANDI',entity_type:'ACTIVITY',details:{timezone:'Europe/Stockholm'},commercial:{currency:'SEK'},operations:{minimum:2,maximum:16}};
const row={entityId:'activity',inventoryType:'ACTIVITY',serviceDate:'2027-01-04',startTime:'09:30',capacityTotal:12,currency:'SEK',priceBasis:'PER_PERSON',publicPrice:700,stopSale:false};
test('manual experience creation is stopped and validates stock',async()=>{
 let h=datedHarness(authority);
 const result=await h.save({row:{...row,payload:{proposalOrigin:{timezone:'UTC'}}}});
 assert.equal(result.item.stop_sale,true);assert.equal(result.item.payload.proposalOrigin,undefined);
 h=datedHarness(authority);
 await assert.rejects(()=>h.save({row:{...row,capacityTotal:17}}),/product maximum/);
 await assert.rejects(()=>h.save({row:{...row,waitlistLimit:1}}),/waitlists/);
 await assert.rejects(()=>h.save({row:{...row,currency:'USD'}}),/settlement currency/);
 await assert.rejects(()=>h.save({row:{...row,serviceDate:'2027-02-30'}}),/valid experience date/);
 assert.equal(h.writes.length,0);
 h=datedHarness(authority,null,[{id:'duplicate'}]);await assert.rejects(()=>h.save({row}),/already exists/);
 h=datedHarness({...authority,source:'TIQETS'});await assert.rejects(()=>h.save({row}),/TIQETS_EXTERNAL_CAPACITY/);
});
test('existing stock opens only within the supported owned flat-fare contract',async()=>{
 const prior={id:'dated',entity_id:'activity',service_date:row.serviceDate,start_time:row.startTime,capacity_total:12,held:0,sold:0,overbooking_limit:0,waitlist_limit:0};
 const open={...row,id:'dated'};
 let h=datedHarness(authority,prior);assert.equal((await h.save({row:open})).item.stop_sale,false);
 h=datedHarness({...authority,source:'SUPPLIER'},prior);await assert.rejects(()=>h.save({row:open}),/explicitly SKANDI-owned/);
 h=datedHarness(authority,prior);await assert.rejects(()=>h.save({row:{...open,childPrice:50}}),/flat per-person/);
});
test('public departure projection excludes expired, unconfirmed and mismatched local rates',()=>{
 const ctx={obj:object,clean,inventoryDepartureInstant};
 const valid=vm.runInNewContext(extract(publicSource,'publicExperienceDeparture')+'\npublicExperienceDeparture',ctx);
 const entry={id:'activity',details:{timezone:'Europe/Stockholm'},commercial:{currency:'SEK'}};
 const departure={entity_id:'activity',service_date:'2027-01-04',start_time:'09:30',available:3,status:'OPEN',booking_cutoff_hours:2,currency:'SEK',price_basis:'PER_PERSON',public_price:700};
 assert.equal(valid(departure,entry,Date.parse('2027-01-04T05:00:00Z')),true);
 assert.equal(valid(departure,entry,Date.parse('2027-01-04T07:00:00Z')),false);
 assert.equal(valid({...departure,status:'CLOSED'},entry,0),false);
 assert.equal(valid({...departure,public_price:0},entry,0),false);
 assert.equal(valid({...departure,currency:'USD'},entry,0),false);
 const schedule=vm.runInNewContext(extract(publicSource,'publicSchedule')+'\npublicSchedule',{clean});
 const projected=schedule({...departure,adult_price:0,child_price:0});
 assert.equal(projected.adultPrice,700);assert.equal(projected.childPrice,null);
});
test('experience editor retains supplier-only controls and legacy reconciliation',()=>{
 assert.match(ui,/function TiqetsExperiencePanel/);assert.match(ui,/INVENTORY_TIQETS_AVAILABILITY/);
 assert.match(ui,/function ExperienceLegacyConflicts/);assert.match(ui,/Renumber stops/);
 assert.match(source,/Tiqets live prices remain supplier-owned/);
 assert.match(source,/Preserve conflicting legacy content/);
});
