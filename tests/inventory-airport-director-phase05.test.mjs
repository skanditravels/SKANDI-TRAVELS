import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {reconcileAirportServiceGuides,projectAirportServiceRows,airportServiceFindings,airportGuidePatch,airportHoursDescription} from '../src/backend/SKANDI_CORE/inventoryTravelGuide.js';
const schedule={weekly:[{days:['MON','TUE'],status:'OPEN',opens:'08:00',closes:'01:00'},{days:['SUN'],status:'CLOSED'}],exceptions:[{date:'2027-01-01',status:'24_HOURS'}]};
const details={terminalsJson:[{terminal:'C'}],shopsJson:[{name:'Shop',terminal:'C',hoursSchedule:schedule}]};
test('structured weekly hours and exceptions retain overnight semantics',()=>{
 const result=reconcileAirportServiceGuides(details,{});
 assert.equal(result.shopsJson[0].openingHours,'Mon, Tue: 08:00–01:00 (next day); Sun: Closed; Exception 2027-01-01: 24 hours');
 assert.equal(airportHoursDescription(schedule),result.shopsJson[0].openingHours);
 assert.equal(projectAirportServiceRows(result.shopsJson)[0].hoursSchedule,undefined);
 assert.throws(()=>reconcileAirportServiceGuides({...details,shopsJson:[{name:'Shop',terminal:'C',hoursSchedule:{...schedule,weekly:[...schedule.weekly,{days:['MON'],status:'CLOSED'}]}}]},{}),/weekday only once/);
 assert.throws(()=>reconcileAirportServiceGuides({...details,shopsJson:[{name:'Shop',terminal:'C',hoursSchedule:{...schedule,exceptions:[{date:'2027-02-30',status:'CLOSED'}]}}]},{}),/valid exception dates/);
 assert.throws(()=>reconcileAirportServiceGuides({...details,shopsJson:[{name:'Shop',terminal:'C',hoursSchedule:{weekly:[{days:['MON'],status:'OPEN',opens:'08:00',closes:'08:00'}],exceptions:[]}}]},{}),/distinct local/);
});
test('new service categories respect terminal references without inventing legacy data',()=>{
 assert.throws(()=>reconcileAirportServiceGuides({...details,shopsJson:[{name:'Shop',terminal:'T5'}]},{}),/existing airport terminal/);
 assert.throws(()=>airportGuidePatch({...details,terminalsJson:[]},{inventory_details:details}),/existing airport terminal/);
 const legacy={inventory_details:{terminalsJson:[],lounges:'Legacy lounge narrative'}};
 assert.deepEqual(airportGuidePatch(legacy.inventory_details,legacy),{});
 assert.ok(airportServiceFindings({...details,amenitiesJson:[{name:'ATM',terminal:'X'}]}).some(i=>i.fieldPath==='details.amenitiesJson'));
});
test('public projection resolves published linked identity and removes internal references',()=>{
 const hotel={name:'Old name',propertyId:'h1',terminal:'C',hoursSchedule:schedule};
 assert.deepEqual(projectAirportServiceRows([hotel],[],'hotel'),[]);
 const current=projectAirportServiceRows([hotel],[{id:'h1',name:'Current hotel'}],'hotel')[0];
 assert.equal(current.name,'Current hotel');assert.equal(current.propertyId,undefined);assert.equal(current.hoursSchedule,undefined);
 const lounge=projectAirportServiceRows([{name:'Lounge',operatingAirlineId:'a1',operator:'Old operator'}],[{id:'a1',name:'Airline'}],'lounge')[0];
 assert.equal(lounge.operator,'Airline');assert.equal(lounge.operatingAirlineId,undefined);
 assert.equal(projectAirportServiceRows('Legacy narrative'),'Legacy narrative');
 const patch=airportGuidePatch({terminalsJson:[{terminal:'C'}],airportHotels:[hotel],lounges:[{name:'Lounge',operatingAirlineId:'a1',operator:'Hidden airline',terminal:'C'}],foodDrinksJson:[{name:'Cafe',hoursSchedule:schedule}]},{});
 assert.deepEqual(JSON.parse(patch.airportHotels),[]);
 assert.ok(!patch.lounges.includes('operatingAirlineId')&&!patch.lounges.includes('Hidden airline'));
 assert.ok(!patch.foodDrinksJson[0].includes('hoursSchedule'));
 assert.ok(patch.foodDrinksJson[0].includes('next day'));
});
test('airport editors and public projection use the same stored service fields',async()=>{
 const ui=await fs.readFile(new URL('../altea-embeds/inventory-control/skandi-inventory-control.js',import.meta.url),'utf8');
 const core=await fs.readFile(new URL('../src/backend/SKANDI_CORE/inventory.js',import.meta.url),'utf8');
 const projection=await fs.readFile(new URL('../src/backend/SKANDI_CORE/publicContentInventoryProjection.js',import.meta.url),'utf8');
 const travel=await fs.readFile(new URL('../skandi-embeds/travel-info/skandi-travel-info.js',import.meta.url),'utf8');
 assert.match(ui,/function AirportServiceHours/);
 for(const key of ['shopsJson','amenitiesJson']){assert.ok(ui.includes(key));assert.ok(projection.includes(key));}
 assert.match(core,/reconcileAirportServiceGuides\(object\(r.details\)/);
 assert.match(core,/resolveCanonicalReference\(row\[field\],\[targetType\]\)/);
 assert.match(core,/swedaviaAirportIata\(record.code\)/);
 assert.match(travel,/a.shops/);assert.match(travel,/a.amenities/);
});
