import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
function extract(s,name,next){const start=s.indexOf('function '+name+'('),end=s.indexOf('\nfunction '+next+'(',start);assert.ok(start>=0&&end>start);return s.slice(start,end)}
const c=vm.createContext({});
vm.runInContext(extract(source,'validateFlightDefinition','validateCabinLayout')+extract(source,'validateCabinLayout','validateMasterRecord')+extract(ui,'flightLocalInstant','FlightDefinitionEditor')+';this.flight=validateFlightDefinition;this.layout=validateCabinLayout;this.duration=flightDurationPreview;this.local=flightLocalInstant;',c);
test('flight definition fields validate routes, local times, dates, offsets and unique weekdays',()=>{
 assert.doesNotThrow(()=>c.flight({originAirportId:'ARN',destinationAirportId:'JFK',departureTime:'10:00',arrivalTime:'12:00',arrivalDayOffset:0,operatingDays:['FRI'],effectiveDate:'2026-12-11',discontinueDate:'2026-12-31',flightNumber:'SK903'}));
 assert.throws(()=>c.flight({originAirportId:'ARN',destinationAirportId:'ARN'}),/must differ/);
 assert.throws(()=>c.flight({arrivalDayOffset:4}),/offset/);
 assert.throws(()=>c.flight({effectiveDate:'2026-02-30'}),/valid schedule dates/);
 assert.throws(()=>c.flight({effectiveDate:'2026-12-15',discontinueDate:'2026-12-11'}),/end date/);
 assert.throws(()=>c.flight({operatingDays:['MON','MON']}),/weekdays/);
 assert.doesNotThrow(()=>c.flight({arrivalDayOffset:7},{arrivalDayOffset:7}));
});
test('marketing flights cannot duplicate or reuse the operating airline',()=>{
 assert.throws(()=>c.flight({airlineId:'SK',codeshares:[{airlineId:'SK',flightNumber:'SK903'}]}),/different marketing airline/);
 assert.throws(()=>c.flight({codeshares:[{airlineId:'DL',flightNumber:'DL1'},{airlineId:'DL',flightNumber:'dl 1'}]}),/Duplicate/);
});
test('date-specific flight duration respects time zones, operating days and DST ambiguity',()=>{
 assert.equal(c.duration({departureTime:'10:00',arrivalTime:'12:00',arrivalDayOffset:0},'2026-12-11','Europe/Stockholm','America/New_York'),480);
 assert.equal(c.duration({departureTime:'22:00',arrivalTime:'10:00',arrivalDayOffset:1},'2026-12-11','America/New_York','Europe/Stockholm'),360);
 assert.equal(c.local('2026-11-01','01:30','America/New_York'),null);
 assert.equal(c.local('2026-03-08','02:30','America/New_York'),null);
 assert.equal(c.duration({departureTime:'10:00',arrivalTime:'12:00',arrivalDayOffset:0,operatingDays:['MON']},'2026-12-11','Europe/Stockholm','America/New_York'),null);
});
test('cabin geometry validates seat bounds without claiming exact capacity',()=>{
 assert.doesNotThrow(()=>c.layout({firstRow:1,lastRow:10,seatPattern:'3-3',exitRows:[5],pitchCm:78},{},58));
 assert.throws(()=>c.layout({firstRow:1,lastRow:10,seatPattern:'3-3'},{},61),/maximum positions/);
 assert.throws(()=>c.layout({firstRow:5,lastRow:1}),/reversed/);
 assert.throws(()=>c.layout({firstRow:1,lastRow:10,exitRows:[11]}),/Exit rows/);
 assert.throws(()=>c.layout({seatPattern:'3--3'}),/seat pattern/);
});
test('phase 06 retains current message and data contracts',()=>{
 assert.match(ui,/INVENTORY_V9_SAVE_AIRCRAFT_CHILD/);
 assert.match(ui,/Aircraft configurations come from Aircraft & Cabin Studio/);
 assert.match(ui,/Flight definition only/);
 assert.match(source,/await validateCabinChange\(current,body\)/);
 assert.match(source,/active equipment configuration belonging to the operating airline/);
 assert.match(source,/Unpublish the aircraft before changing its cabin capacity/);
});

test('deck and exit row validation preserve unknown counts and reject invalid layout',()=>{
 assert.throws(()=>c.layout({deck:'INVALID'}),/valid cabin deck/);
 assert.throws(()=>c.layout({exitRows:[1,1]}),/Exit rows/);
 assert.doesNotThrow(()=>c.layout({deck:'UPPER',firstRow:1,lastRow:2,seatPattern:'2-2'}, {}, null));
 assert.match(source,/Cabin row ranges overlap on the same deck/);
 assert.match(ui,/Use reviewed cabin total/);
 assert.match(ui,/function AirlineHubEditor/);
});
test('fleet synchronization does not recreate archived identities or add cabins to published aircraft',()=>{
 const start=source.indexOf('export async function smartSyncAircraftCore('),end=source.indexOf('export async function getCabinNormalizationPreviewCore(',start);
 const body=source.slice(start,end);
 assert.match(body,/if\(existing\?\.active===false\)/);
 assert.match(body,/if\(buildMissingCabins&&existing\?\.id&&!\(existing\.status/);
 assert.match(body,/const currentCodes=new Set\(current\.map/);
});

test('walkaround deactivation preserves the start scene and active inbound links',async()=>{
 const start=source.indexOf('async function validateWalkaroundChange('),end=source.indexOf('\n// Protect active references',start);
 assert.ok(start>=0&&end>start);
 const current={id:'scene-id',aircraft_id:'aircraft-id',scene_code:'ENTRY',active:true};
 const upper=v=>String(v??'').toUpperCase();
 let parent={walkthrough_start_scene_code:'ENTRY'},scenes=[],views=[],points=[];
 const ctx=vm.createContext({upper,qeq:v=>'eq.'+v,select:async(table)=>table==='travel_info_aircraft'?[parent]:points,selectAllPaged:async(table)=>table==='travel_info_aircraft_walk_scenes'?scenes:views});
 vm.runInContext(source.slice(start,end)+';this.check=validateWalkaroundChange;',ctx);
 await assert.rejects(()=>ctx.check('scene',current,{...current,active:false}),/starting scene/);
 parent={walkthrough_start_scene_code:'OTHER'};scenes=[{id:'other',forward_scene_code:'ENTRY'}];
 await assert.rejects(()=>ctx.check('scene',current,{...current,active:false}),/forward and back/);
 scenes=[];views=[{id:'view-id'}];points=[{id:'point'}];
 await assert.rejects(()=>ctx.check('scene',current,{...current,active:false}),/movement points/);
 points=[];await assert.doesNotReject(()=>ctx.check('scene',current,{...current,active:false}));
 await assert.rejects(()=>ctx.check('scene',current,{...current,scene_code:'RENAMED'}),/stable references/);
});
