import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const source=await fs.readFile(new URL('../src/public/inventoryRecordCapabilities.js',import.meta.url),'utf8');
const {INVENTORY_CATEGORY_CAPABILITIES:C,inventoryCategoryCapabilities:cap,inventoryActivationRequirements:req,validateInventoryActivation:validate,applyInternalLifecycle:apply}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const verified=type=>Object.fromEntries(req(type).flat().map(key=>[key,'VERIFIED']));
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
test('activation needs verified facts, preserves existing activated records and draft saves',()=>{
 assert.throws(()=>validate({entityType:'MANUFACTURER',status:'PUBLISHED'},null,{}),/Verify these facts/);
 assert.doesNotThrow(()=>validate({entityType:'MANUFACTURER',status:'PUBLISHED'},{status:'PUBLISHED',active:true},{}));
 assert.doesNotThrow(()=>validate({entityType:'MANUFACTURER',status:'DRAFT'},null,{}));
 assert.doesNotThrow(()=>validate({entityType:'MANUFACTURER',status:'PUBLISHED'},null,verified('MANUFACTURER')));
 assert.throws(()=>validate({entityType:'MANUFACTURER',status:'PUBLISHED'},{status:'PUBLISHED',active:false},{}),/Verify these facts/);
});
test('supplier contract dates are enforced only at activation',()=>{
 const r={entityType:'SUPPLIER',status:'PUBLISHED',details:{contractStatus:'ACTIVE',contractStart:'2026-01-01',contractEnd:'2026-12-31'}};
 assert.doesNotThrow(()=>validate(r,null,verified('SUPPLIER'),'2026-12-11'));
 assert.throws(()=>validate(r,null,verified('SUPPLIER'),'2027-01-01'),/expired/);
 assert.throws(()=>validate(r,null,verified('SUPPLIER'),'2025-12-31'),/not started/);
 assert.throws(()=>validate({...r,details:{contractStatus:'NEGOTIATION'}},null,verified('SUPPLIER')),/active or expiring/);
});
test('flight definition activation rejects an identical route and does not enable sales',()=>{
 const r={entityType:'FLIGHT',status:'PUBLISHED',details:{originAirportId:'A',destinationAirportId:'A'}};
 assert.throws(()=>validate(r,null,verified('FLIGHT')),/different departure/);
 assert.doesNotThrow(()=>validate({...r,details:{originAirportId:'A',destinationAirportId:'B'}},null,verified('FLIGHT')));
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
