import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {validateCommercialRuleDraft,validateOperationalRuleDraft,cancellationChargePreview} from '../src/backend/SKANDI_CORE/inventoryRuleDraft.js';

const price={code:'P1',market:'SE',currency:'SEK',passenger:'ADULT',basis:'PER_PERSON',supplierCost:800,sellingPrice:1200,validFrom:'2027-01-01',validTo:'2027-03-01'};
test('price proposals require explicit currencies, market, unit and valid date ranges',()=>{
 assert.doesNotThrow(()=>validateCommercialRuleDraft({prices:[price]}));
 assert.throws(()=>validateCommercialRuleDraft({prices:[{...price,sellingPrice:null}]}),/selling price/);
 assert.throws(()=>validateCommercialRuleDraft({prices:[{...price,supplierCost:-1}]}),/supplier cost/);
 assert.throws(()=>validateCommercialRuleDraft({prices:[{...price,currency:'$'}]}),/currency/);
 assert.throws(()=>validateCommercialRuleDraft({prices:[{...price,validFrom:'2027-02-30'}]}),/start date/);
 assert.throws(()=>validateCommercialRuleDraft({prices:[{...price,validTo:'2026-12-31'}]}),/precede/);
 assert.throws(()=>validateCommercialRuleDraft({prices:[price,{...price,code:'p1'}]}),/Duplicate/);
});
const cancellation=[
 {owner:'CUSTOMER',event:'CANCEL',minimumHoursBefore:0,chargePercent:100},
 {owner:'CUSTOMER',event:'CANCEL',minimumHoursBefore:24,chargePercent:50},
 {owner:'CUSTOMER',event:'CANCEL',minimumHoursBefore:168,chargePercent:0},
 {owner:'CUSTOMER',event:'NO_SHOW',chargePercent:100},
 {owner:'SUPPLIER',event:'CANCEL',minimumHoursBefore:0,chargePercent:80}
];
test('cancellation proposals separate customer, supplier and no-show terms',()=>{
 assert.doesNotThrow(()=>validateCommercialRuleDraft({cancellation}));
 assert.deepEqual(cancellationChargePreview(cancellation,'CUSTOMER','CANCEL',24,200),{chargePercent:50,unroundedCharge:100});
 assert.equal(cancellationChargePreview(cancellation,'CUSTOMER','CANCEL',23.99,200).chargePercent,100);
 assert.equal(cancellationChargePreview(cancellation,'CUSTOMER','CANCEL',168,200).chargePercent,0);
 assert.equal(cancellationChargePreview(cancellation,'CUSTOMER','NO_SHOW',null,200).chargePercent,100);
 assert.equal(cancellationChargePreview(cancellation,'SUPPLIER','CANCEL',24,200).chargePercent,80);
 assert.equal(cancellationChargePreview(cancellation,'SUPPLIER','NO_SHOW',null,200),null);
 assert.throws(()=>validateCommercialRuleDraft({cancellation:[cancellation[1]]}),/zero-hour/);
 assert.throws(()=>validateCommercialRuleDraft({cancellation:[cancellation[0],cancellation[0]]}),/Duplicate/);
 assert.throws(()=>validateCommercialRuleDraft({cancellation:[{...cancellation[0],chargePercent:5},cancellation[1]]}),/cannot increase/);
});
test('adjustments distinguish percentage and fixed bases',()=>{
 const row={code:'TAX',kind:'TAX',market:'US',method:'PERCENT',basis:'SELLING_PRICE',amount:8.875};
 assert.doesNotThrow(()=>validateCommercialRuleDraft({adjustments:[row]}));
 assert.throws(()=>validateCommercialRuleDraft({adjustments:[{...row,amount:101}]}),/percentage/);
 assert.throws(()=>validateCommercialRuleDraft({adjustments:[{...row,basis:'PER_BOOKING'}]}),/percentage calculation basis/);
 assert.doesNotThrow(()=>validateCommercialRuleDraft({adjustments:[{...row,method:'FIXED',basis:'PER_BOOKING',currency:'USD',amount:25}]}));
});
const schedule={code:'MORNING',weekdays:['MON','WED','FRI'],localTime:'09:30',timezone:'Europe/Stockholm',minimumParticipants:2,maximumParticipants:15,bookingCutoffMinutes:120};
test('operating schedule validates local time, weekdays, timezone and capacity',()=>{
 assert.doesNotThrow(()=>validateOperationalRuleDraft({schedules:[schedule]},'GUIDED_TOUR'));
 assert.throws(()=>validateOperationalRuleDraft({schedules:[{...schedule,timezone:'Mars/Olympus'}]},'GUIDED_TOUR'),/timezone/);
 assert.throws(()=>validateOperationalRuleDraft({schedules:[{...schedule,weekdays:['MON','MON']}]},'GUIDED_TOUR'),/weekdays/);
 assert.throws(()=>validateOperationalRuleDraft({schedules:[{...schedule,localTime:'24:00'}]},'GUIDED_TOUR'),/start time/);
 assert.throws(()=>validateOperationalRuleDraft({schedules:[{...schedule,minimumParticipants:20}]},'GUIDED_TOUR'),/cannot exceed/);
});
test('SKANDI own bus proposals enforce mandatory driver and host escalation policy',()=>{
 const staffing={operation:'SKANDI_OWN_BUS',driverRequirement:'REQUIRED',hostRequirement:'RECOMMENDED',missingDriverAlertMinutes:120,hostAbsenceAcknowledgement:true};
 assert.doesNotThrow(()=>validateOperationalRuleDraft({staffing},'TRANSFER'));
 assert.throws(()=>validateOperationalRuleDraft({staffing:{...staffing,missingDriverAlertMinutes:60}},'TRANSFER'),/120-minute/);
 assert.throws(()=>validateOperationalRuleDraft({staffing:{...staffing,hostAbsenceAcknowledgement:false}},'TRANSFER'),/OPS acknowledgement/);
 assert.throws(()=>validateOperationalRuleDraft({staffing},'HOTEL'),/transfer record/);
});
test('planning rules remain under explicit draft paths and use authenticated inventory save',async()=>{
 const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
 const core=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
 assert.match(ui,/commercial\.ruleDraft/);assert.match(ui,/operations\.ruleDraft/);
 assert.match(core,/validateCommercialRuleDraft\(bundle\.record\?\.commercial\?\.ruleDraft\)/);
 assert.match(core,/validateOperationalRuleDraft\(bundle\.record\?\.operations\?\.ruleDraft,type\)/);
});
