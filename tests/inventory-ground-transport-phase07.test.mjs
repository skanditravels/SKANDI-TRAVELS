import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {validateOperationalRuleDraft} from '../src/backend/SKANDI_CORE/inventoryRuleDraft.js';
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
