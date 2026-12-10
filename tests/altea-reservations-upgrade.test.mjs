import test from 'node:test';
import {inventoryDatedSaleQuote} from '../src/backend/SKANDI_CORE/inventorySales.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=read('src/backend/SKANDI_CORE/reservations.js');
const source=core.slice(core.indexOf('function matchTransferGeography('),core.indexOf('export async function getPackageTransferMatchesCore('));
const match=new Function(source+';return matchTransferGeography;')();
const transfer={entity_type:'TRANSFER',status:'PUBLISHED',active:true,altea_visible:true,operations:{bookingAvailable:true,requestOnly:false},details:{airportIata:'ARN',destinationId:'city'}};
test('transfer requires airport AND hotel geography and published availability',()=>{
  assert.equal(match(transfer,'ARN',['city']),true);
  assert.equal(match(transfer,'JFK',['city']),false);
  assert.equal(match(transfer,'ARN',['other']),false);
  assert.equal(match({...transfer,status:'REVIEW'},'ARN',['city']),false);
  assert.equal(match({...transfer,operations:{bookingAvailable:true,requestOnly:true}},'ARN',['city']),false);
  assert.equal(match({...transfer,details:{...transfer.details,areaId:'area'}},'ARN',['city']),false);
  assert.equal(match({...transfer,details:{...transfer.details,areaId:'area'}},'ARN',['area','city']),true);
});
test('staff inventory mutation validates transfer and experience before RPC',()=>{
  const body=core.slice(core.indexOf('export async function addReservationInventoryComponentCore'),core.indexOf('export async function releaseReservationInventoryComponentCore'));
  assert.ok(body.indexOf('TRANSFER_PACKAGE_MATCH_REQUIRED')>=0&&body.indexOf('TRANSFER_PACKAGE_MATCH_REQUIRED')<body.indexOf('inventory_altea_add_component_v9'));
  assert.ok(body.indexOf('EXPERIENCE_DEPARTURE_UNAVAILABLE')>=0&&body.indexOf('EXPERIENCE_DEPARTURE_UNAVAILABLE')<body.indexOf('inventory_altea_add_component_v9'));
  assert.match(core,/TRANSFER_PACKAGE_REQUIRED/);
});


test('inventory component changes cannot bypass reservation release',async()=>{
 const extract=(start,end)=>core.slice(core.indexOf(start),core.indexOf(end,core.indexOf(start))).replace(/^export /gm,'');
 const helper=extract('function inventoryManagedComponent','function componentView');
 const updater=extract('export async function updateAlteaBookingComponentCore','function supplierStatus');
 const id='component',before={id,supplier:'SKANDI',source_entity_id:'entity',status:'CONFIRMED',quantity:2,payload:{source:'INVENTORY_CONTROL_V9_12',datedInventoryId:'dated'}};
 const operations=[];
 const update=new Function('obj','upper','clean','isUuid','requireReservationsAccessCore','componentRow','releaseReservationInventoryComponentCore','componentView','patch',helper+'\n'+updater+'\nreturn updateAlteaBookingComponentCore;')(v=>v||{},v=>String(v||'').toUpperCase(),v=>String(v||''),()=>true,async()=>({}),async()=>before,async input=>{operations.push('release');return{ok:true}},v=>v,async()=>{operations.push('patch');return[]});
 await assert.rejects(()=>update({componentId:id,patch:{quantity:5}}),/must be serviced/);
 await assert.rejects(()=>update({componentId:id,patch:{status:'SELECTED'}}),/must be serviced/);
 await assert.rejects(()=>update({componentId:id,patch:{payload:{datedInventoryId:'different'}}}),/must be serviced/);
 assert.deepEqual(operations,[]);
 assert.equal((await update({componentId:id,status:'CONFIRMED'})).ok,true);
 await update({componentId:id,status:'CANCELLED'});
 assert.deepEqual(operations,['release']);
});

test('selection retry matches exact inventory, date and quantity',()=>{
 const helper=core.slice(core.indexOf('function inventoryManagedComponent'),core.indexOf('function componentView'));
 const matchSelection=new Function('obj','upper',helper+';return matchesInventorySelection')(v=>v||{},v=>String(v||'').toUpperCase());
 const row={supplier:'SKANDI',status:'CONFIRMED',source_entity_id:'entity',quantity:2,payload:{source:'INVENTORY_CONTROL_V9_12',datedInventoryId:'dated'}};
 assert.equal(matchSelection(row,'entity','dated',2),true);
 assert.equal(matchSelection(row,'entity','dated',3),false);
 assert.equal(matchSelection(row,'entity','other',2),false);
 assert.equal(matchSelection({...row,supplier:'DUFFEL'},'entity','dated',2),false);
 assert.equal(matchSelection({...row,status:'REMOVED'},'entity','dated',2),false);
});

test('release rejects supplier and inconsistent capacity before the RPC',async()=>{
 const helper=core.slice(core.indexOf('function inventoryManagedComponent'),core.indexOf('function componentView'));
 const release=core.slice(core.indexOf('export async function releaseReservationInventoryComponentCore'),core.indexOf('export async function getReservationInventoryStatusCore')).replace(/^export /gm,'');
 let row={id:'component',supplier:'SKANDI',status:'CONFIRMED',source_entity_id:'entity',quantity:2,payload:{source:'INVENTORY_CONTROL_V9_12',datedInventoryId:'dated'}};
 let capacity={id:'dated',entity_id:'entity',sold:2},calls=0;
 const run=new Function('obj','upper','isUuid','requireReservationsAccessCore','componentRow','select','qeq','rpcRequest','actor',helper+'\n'+release+'\nreturn releaseReservationInventoryComponentCore')(v=>v||{},v=>String(v||'').toUpperCase(),()=>true,async()=>({}),async()=>row,async()=>[capacity],v=>'eq.'+v,async()=>{calls++;return{...row,status:'REMOVED'}},()=>null);
 row={...row,supplier:'DUFFEL'};
 await assert.rejects(()=>run({componentId:row.id}),/SUPPLIER_COMPONENT_MUST_BE_SERVICED_EXTERNALLY/);
 row={...row,supplier:'SKANDI'};capacity={...capacity,sold:1};
 await assert.rejects(()=>run({componentId:row.id}),/does not reconcile/);
 capacity={...capacity,sold:2};
 assert.equal((await run({componentId:row.id})).component.status,'REMOVED');
 row={...row,status:'REMOVED'};
 assert.equal((await run({componentId:row.id})).alreadyReleased,true);
 assert.equal(calls,1);
});

test('IC-07 managed transfer matching uses the exact released departure quote and local cutoff',()=>{
 const code=core.slice(core.indexOf('function managedPackageTransferQuote('),core.indexOf('export async function getPackageTransferMatchesCore('));
 const quote=new Function('obj','inventoryDatedSaleQuote',code+';return managedPackageTransferQuote;')(v=>v||{},inventoryDatedSaleQuote);
 const product={id:'transfer',status:'PUBLISHED',active:true,customer_visible:true,altea_visible:true,details:{direction:'INBOUND',vehicleCapacity:10,timezone:'Europe/Stockholm'},commercial:{currency:'SEK'},operations:{inventorySalesControlVersion:'ALTEA_V1',bookingAvailable:true}};
 const line={id:'line',entity_id:'transfer',service_date:'2027-01-03',start_time:'13:00',status:'OPEN',available:4,public_price:200,currency:'SEK',booking_cutoff_hours:2,price_basis:'PER_PERSON_ONE_WAY',capacity_total:10};
 const instant=Date.parse('2027-01-03T08:00:00Z');
 assert.equal(quote(product,line,2,'SEK',instant).unit,200);
 assert.equal(quote(product,line,5,'SEK',instant),null);
 assert.equal(quote(product,line,2,'USD',instant),null);
 assert.equal(quote(product,{...line,child_price:100},2,'SEK',instant),null);
 assert.equal(quote(product,{...line,public_price:0},2,'SEK',instant),null);
 assert.equal(quote(product,{...line,start_time:'11:00'},2,'SEK',instant),null);
 assert.equal(quote({...product,customer_visible:false},line,2,'SEK',instant),null);
 assert.equal(quote({...product,operations:{...product.operations,bookingAvailable:false}},line,2,'SEK',instant),null);
 assert.equal(quote({...product,operations:{bookingAvailable:true}},line,2,'SEK',instant),undefined);
});
