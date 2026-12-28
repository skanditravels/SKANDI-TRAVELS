import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const source=await fs.readFile(new URL('../src/public/inventoryRecordCapabilities.js',import.meta.url),'utf8');
const {INVENTORY_CATEGORY_CAPABILITIES:C,inventoryCategoryCapabilities:cap,inventoryActivationRequirements:req,validateInventoryActivation:validate,applyInternalLifecycle:apply}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('every category has explicit capabilities; unknown categories fail closed',()=>{
 for(const type of ['COUNTRY','STATE','REGION','CITY','DESTINATION','AREA','AIRPORT','AIRLINE','HOTEL','FLIGHT','GUIDED_TOUR','ACTIVITY','PARTNER_TICKET','TRANSFER','CAR_RENTAL','PACKAGE','ANCILLARY','SUPPLIER','BRAND','AIRLINE_GROUP','HOTEL_GROUP','CORPORATE_GROUP','MANUFACTURER','VEHICLE_MODEL','PORT_TERMINAL','POINT_OF_INTEREST','CRUISE_LINE','RAIL_OPERATOR','FIDS_AIRLINE','AIRCRAFT','DATED_INVENTORY','FLIGHT_LEG','SCHEDULE_LINE','BOOKING_CLASS','NESTING_CONTROL','RATE_PLAN'])assert.ok(C[type],type);
 assert.equal(cap('UNKNOWN').content,false);
 assert.equal(cap('UNKNOWN').salesReview,false);
});
test('internal categories cannot present website publication or sales controls',()=>{
 for(const type of ['MANUFACTURER','SUPPLIER','AIRLINE_GROUP','BRAND','FLIGHT','FIDS_AIRLINE','VEHICLE_MODEL']){
  for(const flag of ['content','seo','catalog','commercial','operations','salesReview'])assert.equal(cap(type)[flag],false,type+':'+flag);
 }
 assert.equal(cap('SUPPLIER').partnerPlacement,true);
 assert.equal(cap('AIRPORT').content,true);
 assert.equal(cap('HOTEL').salesReview,true);
});
test('activation checks required fields and preserves active records and drafts',()=>{
 const record={entityType:'MANUFACTURER',status:'PUBLISHED'};
 assert.deepEqual(req('MANUFACTURER'),[['name'],['code']]);
 assert.throws(()=>validate(record,null),/Complete these fields/);
 assert.doesNotThrow(()=>validate(record,{status:'PUBLISHED',active:true}));
 assert.doesNotThrow(()=>validate({...record,status:'DRAFT'},null));
 assert.doesNotThrow(()=>validate({...record,name:'Example',code:'ABC'},null));
 assert.throws(()=>validate(record,{status:'PUBLISHED',active:false}),/Complete these fields/);
});
test('supplier contract dates are enforced only at activation',()=>{
 const r={entityType:'SUPPLIER',name:'Supplier',code:'SUP',status:'PUBLISHED',details:{legalName:'Example',contractStatus:'ACTIVE',contractStart:'2026-01-01',contractEnd:'2026-12-31'}};
 assert.doesNotThrow(()=>validate(r,null,'2026-12-11'));
 assert.throws(()=>validate(r,null,'2027-01-01'),/expired/);
 assert.throws(()=>validate(r,null,'2025-12-31'),/not started/);
 assert.throws(()=>validate({...r,details:{...r.details,contractStatus:'NEGOTIATION'}},null),/active or expiring/);
});
test('flight definition activation rejects an identical route and does not enable sales',()=>{
 const r={entityType:'FLIGHT',code:'FL1',name:'Schedule',status:'PUBLISHED',details:{airlineId:'carrier',flightNumber:'1',originAirportId:'A',destinationAirportId:'A'}};
 assert.throws(()=>validate(r,null),/different departure/);
 assert.doesNotThrow(()=>validate({...r,details:{...r.details,originAirportId:'A',destinationAirportId:'B'}},null));
});

test('new internal drafts stay inactive and ordinary saves preserve legacy records',()=>{
 assert.equal(apply({entityType:'MANUFACTURER',status:'DRAFT',active:true}).active,false);
 assert.equal(apply({entityType:'SUPPLIER',status:'REVIEW',active:true},{status:'REVIEW',active:true}).active,true);
 assert.equal(apply({entityType:'SUPPLIER',status:'HIDDEN',active:true},{status:'PUBLISHED',active:true}).active,false);
 const active=apply({entityType:'FLIGHT',status:'PUBLISHED',active:true,customerVisible:true});
 assert.equal(active.customerVisible,false);
 assert.equal(active.active,true);
 assert.equal(apply({entityType:'HOTEL',status:'DRAFT',active:true}).active,true);
});
